// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title LockBridge
 * @notice Deployed on Chain A (source chain).
 *         Locks native ERC-20 tokens to bridge out, and unlocks them when
 *         the relayer submits a verified burn event from Chain B.
 */
contract LockBridge is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable token;
    address public relayer;
    uint256 public nonce;

    mapping(uint256 => bool) public processedNonces;

    error ZeroAmount();
    error ZeroAddress();
    error OnlyRelayer();
    error NonceAlreadyProcessed(uint256 nonce);

    event Locked(
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        uint256 indexed nonce,
        uint256 targetChainId
    );
    event Unlocked(
        address indexed recipient,
        uint256 amount,
        uint256 indexed sourceNonce
    );
    event RelayerUpdated(address indexed newRelayer);

    constructor(address _token, address _relayer) Ownable(msg.sender) {
        if (_token == address(0) || _relayer == address(0)) revert ZeroAddress();
        token = IERC20(_token);
        relayer = _relayer;
    }

    modifier onlyRelayer() {
        if (msg.sender != relayer) revert OnlyRelayer();
        _;
    }

    function setRelayer(address _relayer) external onlyOwner {
        if (_relayer == address(0)) revert ZeroAddress();
        relayer = _relayer;
        emit RelayerUpdated(_relayer);
    }

    /**
     * @notice Lock tokens on Chain A to mint wrapped tokens on Chain B.
     *         Caller must approve this contract to spend `amount` first.
     */
    function lock(
        address recipient,
        uint256 amount,
        uint256 targetChainId
    ) external nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        uint256 currentNonce = ++nonce;
        token.safeTransferFrom(msg.sender, address(this), amount);

        emit Locked(msg.sender, recipient, amount, currentNonce, targetChainId);
    }

    /**
     * @notice Unlock tokens on Chain A after a burn on Chain B.
     *         Protected against replay attacks via `processedNonces`.
     */
    function unlock(
        address recipient,
        uint256 amount,
        uint256 sourceNonce
    ) external onlyRelayer nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (processedNonces[sourceNonce]) revert NonceAlreadyProcessed(sourceNonce);

        processedNonces[sourceNonce] = true;
        token.safeTransfer(recipient, amount);

        emit Unlocked(recipient, amount, sourceNonce);
    }
}
