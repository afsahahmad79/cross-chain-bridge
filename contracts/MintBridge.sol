// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {WrappedToken} from "./WrappedToken.sol";

/**
 * @title MintBridge
 * @notice Deployed on Chain B (destination chain).
 *         Mints wrapped tokens when the relayer confirms a lock on Chain A,
 *         and burns them to release the original tokens back on Chain A.
 */
contract MintBridge is Ownable, ReentrancyGuard {
    WrappedToken public immutable wrappedToken;
    address public relayer;
    uint256 public nonce;

    mapping(uint256 => bool) public processedNonces;

    error ZeroAmount();
    error ZeroAddress();
    error OnlyRelayer();
    error NonceAlreadyProcessed(uint256 nonce);

    event Minted(
        address indexed recipient,
        uint256 amount,
        uint256 indexed sourceNonce
    );
    event Burned(
        address indexed sender,
        address indexed recipient,
        uint256 amount,
        uint256 indexed nonce,
        uint256 targetChainId
    );
    event RelayerUpdated(address indexed newRelayer);

    constructor(address _wrappedToken, address _relayer) Ownable(msg.sender) {
        if (_wrappedToken == address(0) || _relayer == address(0)) revert ZeroAddress();
        wrappedToken = WrappedToken(_wrappedToken);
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
     * @notice Mint wrapped tokens on Chain B after a lock on Chain A.
     */
    function mint(
        address recipient,
        uint256 amount,
        uint256 sourceNonce
    ) external onlyRelayer nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        if (processedNonces[sourceNonce]) revert NonceAlreadyProcessed(sourceNonce);

        processedNonces[sourceNonce] = true;
        wrappedToken.mint(recipient, amount);

        emit Minted(recipient, amount, sourceNonce);
    }

    /**
     * @notice Burn wrapped tokens on Chain B to unlock original tokens on Chain A.
     */
    function burn(
        address recipient,
        uint256 amount,
        uint256 targetChainId
    ) external nonReentrant {
        if (recipient == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        uint256 currentNonce = ++nonce;
        wrappedToken.burnFrom(msg.sender, amount);

        emit Burned(msg.sender, recipient, amount, currentNonce, targetChainId);
    }
}
