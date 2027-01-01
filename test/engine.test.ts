import assert from "assert";
import { X402SessionAuth } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * End-to-end smoke tests for the stateless x402 session auth flow.
 *
 * The suite exercises the public surface of `X402SessionAuth` and
 * `X402PaymentHandler` without any network or persistence layer:
 *
 * 1. Operation processing without payment (recorded as PENDING).
 * 2. x402 receipt generation and verification, including expiry and
 *    zero-amount boundary checks that must be rejected.
 * 3. Operation processing with a verified receipt (recorded as VERIFIED)
 *    and the resulting aggregate stats.
 *
 * Each section builds on the previous one, so the engine instance is
 * shared across all three paths and the final stats assertion reflects
 * the combined history of every operation processed above.
 */
function runTests() {
  console.log("Running test suite for kite-x402-session-auth...");

  // Shared configuration used by both the engine and the payment handler.
  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new X402SessionAuth(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing
  // An unverified operation should be recorded as PENDING with a generated id.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification
  // Build a valid payment requirement and confirm the handler produces a
  // receipt attributed to the configured payer that verifies cleanly.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
  };

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 2b: Boundary checks for expired and zero-amount requirements
  // Expired requirements must never verify, even with a matching receipt.
  // The receipt is generated from the expired requirement itself so that
  // only the expiry window can cause the rejection.
  const expiredRequirement: X402PaymentRequirement = {
    ...requirement,
    nonce: "nonce-expired",
    expiry: Date.now() - 1000,
  };
  const expiredReceipt = handler.generateReceipt(expiredRequirement);
  assert.strictEqual(
    handler.verifyReceipt(expiredReceipt, expiredRequirement),
    false,
    "expired requirement must not verify"
  );

  // Zero-amount requirements must also be rejected as invalid payments.
  // As with expiry, the receipt matches the requirement exactly, isolating
  // the amount boundary as the sole reason for rejection.
  const zeroAmountRequirement: X402PaymentRequirement = {
    ...requirement,
    nonce: "nonce-zero",
    amount: 0n,
  };
  const zeroAmountReceipt = handler.generateReceipt(zeroAmountRequirement);
  assert.strictEqual(
    handler.verifyReceipt(zeroAmountReceipt, zeroAmountRequirement),
    false,
    "zero-amount requirement must not verify"
  );

  // Test 3: Verified operation processing
  // A valid receipt upgrades the operation to VERIFIED and is counted in stats.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  // Aggregate stats should account for both operations processed so far:
  // the PENDING one from Test 1 and the VERIFIED one above.
  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  console.log("✅ All kite-x402-session-auth test assertions passed successfully!");
}

runTests();
