import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * X402SessionAuth
 * Stateless Ephemeral Session Key & Delegated Allowance Manager for x402 Services
 *
 * The manager keeps no durable session state: each operation is tracked in memory
 * only long enough to correlate a payload with an optional x402 payment receipt.
 * Ephemeral session keys and delegated allowances are handled by the underlying
 * {@link X402PaymentHandler}, while this class owns the operation ledger.
 *
 * The ledger is a plain in-memory `Map` with no eviction or TTL: records live for
 * the lifetime of this instance and are lost when it is garbage collected. Callers
 * that need durable auditing should persist the returned {@link ExecutionRecord}s
 * themselves.
 *
 * Typical lifecycle:
 * 1. Construct with an {@link AgentConfig} and the agent's private key.
 * 2. Call {@link initialize} once to log the active agent and Kite Network chain id.
 * 3. Call {@link processOperation} for each request, passing a receipt when payment
 *    has already been settled so the record is marked `VERIFIED`.
 * 4. Inspect individual operations with {@link getRecord} or aggregate counts with
 *    {@link getStats}.
 */
export class X402SessionAuth {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  /**
   * Create a session auth manager for a single agent.
   *
   * @param config - Agent configuration, including `agentId` and `accountAddress`.
   * @param privateKey - Private key used to sign x402 payment requests. It is passed
   *                     straight to {@link X402PaymentHandler} and never stored on
   *                     this class or written to the ledger.
   */
  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  /**
   * Log that the manager is ready for the configured agent on Kite Network.
   *
   * This is intentionally side-effect free beyond the log line; no network
   * handshake or key material is persisted. It is safe to call more than once,
   * though each call emits another log line.
   *
   * @returns Nothing; the only observable effect is the emitted log line.
   */
  public initialize(): void {
    console.log(`[X402SessionAuth] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  /**
   * Record an operation and, when a receipt is supplied, mark it as verified.
   *
   * The operation id is generated locally (`op_` + 8 random bytes) and the payload
   * is hashed with SHA-256 so the stored record can be audited without retaining
   * the original payload body. Note that key ordering in `payload` affects the
   * digest, so callers should serialize consistently when comparing digests.
   *
   * The receipt is stored verbatim and is not validated here: supplying any
   * truthy receipt marks the record `VERIFIED`, so callers are responsible for
   * confirming settlement before passing one in. Values that `JSON.stringify`
   * drops (for example `undefined` properties or functions) do not contribute to
   * the digest.
   *
   * @param payload - Arbitrary operation payload; serialized with `JSON.stringify` before hashing.
   * @param receipt - Optional x402 receipt. When present the record status is `VERIFIED`,
   *                  otherwise it stays `PENDING`.
   * @returns The newly created {@link ExecutionRecord}, already stored in the in-memory ledger.
   */
  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const payloadStr = JSON.stringify(payload);
    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  /**
   * Look up a previously processed operation by its generated id.
   *
   * Records are never evicted, so this returns `undefined` only when the id was
   * never issued by this instance.
   *
   * @param id - Operation id returned by {@link processOperation}.
   * @returns The matching record, or `undefined` when the id is unknown.
   */
  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  /**
   * Summarize the in-memory ledger.
   *
   * Counts are computed on demand by scanning the ledger, so the cost grows with
   * the number of tracked operations. Records marked `PENDING` are included in
   * `totalRecords` but not in `verifiedCount`.
   *
   * @returns Total number of tracked operations and how many are `VERIFIED`.
   */
  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }
}
