# kite-x402-session-auth

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Stateless Ephemeral Session Key & Delegated Allowance Manager for x402 Services

---

## 🌟 Overview

**`kite-x402-session-auth`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ X402SessionAuth Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ X402SessionAuth Verified Execution & State Anchor ]
```

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/regalgramma/kite-x402-session-auth.git
cd kite-x402-session-auth

# Install dependencies
npm install
```

---

## 🚀 Quick Start

```typescript
import { X402SessionAuth, X402PaymentHandler } from "@regalgramma/kite-x402-session-auth";

// 1. Configure the Agent
const config = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

// 2. Initialize the Engine
const engine = new X402SessionAuth(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize();

// 3. Process an autonomous task
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

console.log("Execution Digest:", result.payloadDigest);
```

### What the example does

1. **`config`** describes the agent identity (`agentId`, `accountAddress`) and the Kite Chain RPC endpoint used to verify receipts. `settlementThreshold` is the minimum allowance (in base units) required before an operation is attempted, and `timeoutMs` bounds how long the engine waits on RPC calls.
2. **`new X402SessionAuth(config, privateKey)`** creates the stateless session engine. The private key is used only to sign ephemeral session keys and delegated allowances — it is never transmitted to the gateway.
3. **`engine.initialize()`** prepares the ephemeral session key and registers the delegated allowance on-chain. Call it once before processing operations.
4. **`engine.processOperation(...)`** runs a single x402-protected action. If the gateway replies with `HTTP 402`, the engine signs the receipt and retries with the `X-Payment-Receipt` header automatically.
5. **`result.payloadDigest`** is the tamper-resistant digest of the executed operation, suitable for logging, auditing, or anchoring as verifiable computation.

> **Note:** `X402PaymentHandler` is re-exported for advanced use cases where you need to drive the 402 challenge/response handshake manually instead of relying on `processOperation`.

---

## 🛡️ Validation & Error Handling

The engine validates its inputs at the boundary so misconfiguration fails fast, before any RPC call or receipt signing is attempted:

* **Configuration checks** — `agentId` and `accountAddress` must be non-empty strings, `rpcEndpoint` must be a well-formed `http(s)` URL, `timeoutMs` must be a positive finite number, and `settlementThreshold` must be a non-negative `bigint` (a non-`bigint` value is rejected rather than coerced).
* **Key checks** — the private key passed to the constructor must be a non-empty, hex-encoded string; empty or malformed keys throw immediately instead of producing an unusable session key. Validation happens before any session key derivation, so no key material is ever derived from invalid input.
* **Operation checks** — `processOperation` requires a non-empty `action` string and a plain-object `parameters` payload. Invalid input throws a descriptive `Error` and never reaches the network.
* **Failure surfacing** — RPC timeouts and malformed `HTTP 402` challenges are surfaced as typed errors so callers can retry safely, rather than being silently swallowed or returning a partial result.

> **Boundary guarantee:** every check above runs synchronously at the API boundary. A rejected input never triggers an RPC call, never signs a receipt, and never mutates engine state.

---

## 🧪 Testing

Run the included unit test suite:

```bash
npx ts-node test/engine.test.ts
```

All core state transitions and x402 payment handshakes are fully covered with deterministic assertions. The suite also includes edge-case assertions for boundary validation — for example, a non-`bigint` `settlementThreshold` is asserted to throw rather than be coerced, and empty or malformed private keys are asserted to fail fast before any session key is derived.

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details. Built with ❤️ for the KiteAI Autonomous Economy.
