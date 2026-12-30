import { Interface } from "ethers";
import { describe, expect, it } from "vitest";
import {
  LOCK_BRIDGE_ABI,
  MINT_BRIDGE_ABI,
  parseBridgeNonce,
  type RawLog,
} from "./bridge";

const BRIDGE = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";

const lockInterface = new Interface(LOCK_BRIDGE_ABI);
const mintInterface = new Interface(MINT_BRIDGE_ABI);

describe("parseBridgeNonce", () => {
  it("reads the nonce from a Locked event on the expected bridge", () => {
    const encoded = lockInterface.encodeEventLog("Locked", [
      OTHER,
      OTHER,
      250n,
      7n,
      84532n,
    ]);
    const logs: RawLog[] = [
      { address: OTHER, topics: ["0xdeadbeef"], data: "0x" },
      { address: BRIDGE, topics: encoded.topics, data: encoded.data },
    ];

    expect(parseBridgeNonce({ logs }, "A_TO_B", BRIDGE)).toBe(7n);
  });

  it("reads the nonce from a Burned event on the expected bridge", () => {
    const encoded = mintInterface.encodeEventLog("Burned", [
      OTHER,
      OTHER,
      100n,
      12n,
      11155111n,
    ]);
    const receipt = {
      logs: [{ address: BRIDGE, topics: encoded.topics, data: encoded.data }],
    };

    expect(parseBridgeNonce(receipt, "B_TO_A", BRIDGE)).toBe(12n);
  });

  it("returns null when the expected event or bridge is missing", () => {
    const encoded = lockInterface.encodeEventLog("Locked", [
      OTHER,
      OTHER,
      250n,
      7n,
      84532n,
    ]);

    expect(
      parseBridgeNonce(
        { logs: [{ address: OTHER, topics: encoded.topics, data: encoded.data }] },
        "A_TO_B",
        BRIDGE,
      ),
    ).toBeNull();

    expect(
      parseBridgeNonce(
        { logs: [{ address: BRIDGE, topics: encoded.topics, data: encoded.data }] },
        "B_TO_A",
        BRIDGE,
      ),
    ).toBeNull();

    expect(parseBridgeNonce({ logs: [] }, "A_TO_B", BRIDGE)).toBeNull();
  });
});
