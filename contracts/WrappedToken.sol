// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title WrappedToken
 * @notice ERC-20 representation of the source-chain token on Chain B.
 *         Only the MintBridge contract can mint and burn.
 */
contract WrappedToken is ERC20, Ownable {
    address public bridge;

    error OnlyBridge();
    error ZeroAddress();

    event BridgeUpdated(address indexed newBridge);

    constructor(string memory name_, string memory symbol_)
        ERC20(name_, symbol_)
        Ownable(msg.sender)
    {}

    modifier onlyBridge() {
        if (msg.sender != bridge) revert OnlyBridge();
        _;
    }

    function setBridge(address _bridge) external onlyOwner {
        if (_bridge == address(0)) revert ZeroAddress();
        bridge = _bridge;
        emit BridgeUpdated(_bridge);
    }

    function mint(address to, uint256 amount) external onlyBridge {
        _mint(to, amount);
    }

    function burnFrom(address from, uint256 amount) external onlyBridge {
        _burn(from, amount);
    }
}
