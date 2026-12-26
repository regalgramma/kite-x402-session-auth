import assert from "assert";
import { X402SessionAuth } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * End-to-end smoke tests for the stateless x402 session auth flow.
 *
 * Covers three paths:
 * 1. Operation processing without payment (recorded as PENDING).
 * 2. x402 receipt generation and verification, including expiry and
 *    zero-amount boundary checks that must be rejected.
 * 3. Operation processing with a verified receipt (recorded as VERIFIED)
 *    and the resulting aggregate stats.
 */
function runTests() {
  console.log("Running test suite for kite-x402-session-auth...");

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

  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  console.log("✅ All kite-x402-session-auth test assertions passed successfully!");
}

runTests();
