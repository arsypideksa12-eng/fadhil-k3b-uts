# Security Specification & Red Team Matrix — Karsa Living

## 1. Data Invariants
1. **Catalog Integrity**: Only verified admins (`pideksaarsy1206@gmail.com` or registered `/admins/{uid}`) may create, delete, or alter product prices, names, or descriptions. Verified customers may only decrement `stock` during order placement (`stock >= 0 && stock < existing().stock`) with server timestamp `updatedAt == request.time`.
2. **PII Isolation**: Customer profiles (`/customers/{customerId}`) containing `email`, `phone`, `address`, `city`, and `postalCode` are strictly readable and writable only by the owning user (`request.auth.uid == customerId`) or verified admins. Blanket `list` on `/customers` is restricted strictly to admins.
3. **Cart Ownership**: `/carts/{userId}/items/{productId}` is readable and writable exclusively by the owning verified user (`request.auth.uid == userId`), and `productId` must match an existing product in `/products/{productId}`.
4. **Order Integrity & Payment Proof Lifecycle**:
   - An order cannot exist without an existing customer record (`/customers/{uid}`), valid bounded items list (`1..20`), and server-enforced timestamps (`createdAt == request.time`, `updatedAt == request.time`).
   - New orders MUST start with `paymentStatus == 'waiting_verification'` and `orderStatus == 'pending_payment'`.
   - Customers CANNOT approve their own payment proof or modify `orderStatus`, `totalAmount`, or `adminNote`. Customers may only re-upload `paymentProofUrl` and `paymentReference` when `existing().paymentStatus == 'rejected'`.
   - `list` queries on `/orders` enforce `resource.data.customerId == request.auth.uid || isAdmin()`.
5. **Email Verification**: Every authenticated write requires `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Malicious Payloads
1. **Identity Spoofing (Order Create)**: Customer A creates an order with `customerId: "customerB"` -> DENIED.
2. **Self-Approval Escalation (Order Create)**: Customer creates an order pre-marked `paymentStatus: "approved"` and `orderStatus: "completed"` -> DENIED.
3. **Shadow Field Injection (Product Create/Update)**: Payload includes extra ghost field `isVerified: true` -> DENIED via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
4. **Unverified Email Spoof**: User with matching admin email but `email_verified: false` attempts admin write -> DENIED.
5. **PII Scraping (Customer List)**: Non-admin authenticated user attempts `list` on `/customers` -> DENIED.
6. **Cross-User Order Read**: Customer A calls `get` on `/orders/orderBelongingToB` -> DENIED.
7. **ID Poisoning**: Document ID contains 500 chars or `/` or spaces -> DENIED by `isValidId()`.
8. **Price Tampering by Customer**: Customer attempts to update `/products/{id}` `price: 1` -> DENIED (`affectedKeys().hasOnly(['stock', 'updatedAt'])` only).
9. **Negative Stock Manipulation**: Customer attempts to set `stock: -5` or increase `stock: 999` -> DENIED (`incoming().stock >= 0 && incoming().stock < existing().stock`).
10. **Customer Self-Approving Rejected Payment**: Customer updates `paymentStatus` from `'rejected'` directly to `'approved'` -> DENIED.
11. **Timestamp Forgery**: Client sends backdated `createdAt` (`request.time - 1 day`) -> DENIED (`incoming().createdAt == request.time`).
12. **Unbounded Array / Payload DoS**: Order created with 100 items or 2MB string description -> DENIED by `.size()` checks.
