export interface Example {
  readonly id: string;
  readonly label: string;
  readonly rootName: string;
  readonly text: string;
}

const githubUser = `{
  "login": "octocat",
  "id": 583231,
  "node_id": "MDQ6VXNlcjU4MzIzMQ==",
  "avatar_url": "https://avatars.githubusercontent.com/u/583231?v=4",
  "html_url": "https://github.com/octocat",
  "type": "User",
  "site_admin": false,
  "name": "The Octocat",
  "company": "@github",
  "blog": "https://github.blog",
  "location": "San Francisco",
  "email": null,
  "hireable": null,
  "bio": null,
  "twitter_username": null,
  "public_repos": 8,
  "public_gists": 8,
  "followers": 21458,
  "following": 9,
  "created_at": "2011-01-25T18:44:36Z",
  "updated_at": "2026-11-02T09:12:51Z",
  "plan": {
    "name": "pro",
    "space": 976562499,
    "collaborators": 0,
    "private_repos": 9999
  }
}`;

const orders = `[
  {
    "id": "6f1c2a8e-3b4d-4c5e-9f60-718293a4b5c6",
    "status": "delivered",
    "placed_at": "2026-11-28T14:03:11Z",
    "delivered_on": "2026-12-02",
    "customer": { "id": 1042, "name": "Ana Souza", "email": "ana.souza@example.com" },
    "items": [
      { "sku": "KB-75-BRN", "name": "Mechanical keyboard", "quantity": 1, "unit_price": 129.9 },
      { "sku": "CBL-USBC-2M", "name": "USB-C cable", "quantity": 2, "unit_price": 9.5 }
    ],
    "shipping_address": { "street": "Rua Augusta, 1500", "city": "Sao Paulo", "postal_code": "01304-001", "country": "BR" },
    "billing_address": { "street": "Rua Augusta, 1500", "city": "Sao Paulo", "postal_code": "01304-001", "country": "BR" },
    "coupon": "BLACKFRIDAY",
    "total": 148.9
  },
  {
    "id": "0b9e7d6c-5a4f-4e3d-8c2b-1a0f9e8d7c6b",
    "status": "shipped",
    "placed_at": "2026-12-09T08:41:57Z",
    "customer": { "id": 2210, "name": "Lucas Lima", "email": "lucas@example.org" },
    "items": [
      { "sku": "MON-27-4K", "name": "27\\" 4K monitor", "quantity": 1, "unit_price": 399, "gift_wrap": true }
    ],
    "shipping_address": { "street": "Av. Paulista, 900", "city": "Sao Paulo", "postal_code": "01310-100", "country": "BR" },
    "billing_address": { "street": "Rua XV de Novembro, 50", "city": "Curitiba", "postal_code": "80020-310", "country": "BR" },
    "notes": null,
    "total": 399
  },
  {
    "id": "c4d5e6f7-a8b9-4c0d-a1e2-f3a4b5c6d7e8",
    "status": "delivered",
    "placed_at": "2026-12-01T19:20:00Z",
    "delivered_on": "2026-12-05",
    "customer": { "id": 1042, "name": "Ana Souza", "email": "ana.souza@example.com" },
    "items": [
      { "sku": "MSE-ERGO", "name": "Ergonomic mouse", "quantity": 1, "unit_price": 59.99 }
    ],
    "shipping_address": { "street": "Rua Augusta, 1500", "city": "Sao Paulo", "postal_code": "01304-001", "country": "BR" },
    "billing_address": { "street": "Rua Augusta, 1500", "city": "Sao Paulo", "postal_code": "01304-001", "country": "BR" },
    "notes": "Leave with the doorman",
    "total": 59.99
  },
  {
    "id": "9a8b7c6d-5e4f-4a3b-b2c1-d0e9f8a7b6c5",
    "status": "pending",
    "placed_at": "2026-12-14T22:05:43Z",
    "customer": { "id": 3307, "name": "Beatriz Rocha", "email": "bia.rocha@example.com" },
    "items": [],
    "shipping_address": { "street": "Rua da Bahia, 1148", "city": "Belo Horizonte", "postal_code": "30160-011", "country": "BR" },
    "billing_address": { "street": "Rua da Bahia, 1148", "city": "Belo Horizonte", "postal_code": "30160-011", "country": "BR" },
    "total": 0
  }
]`;

const eventLog = `{"ts":"2026-12-15T10:00:01.120Z","event":"page_view","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","path":"/pricing","referrer":"https://www.google.com/"}
{"ts":"2026-12-15T10:00:07.481Z","event":"click","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","path":"/pricing","target":{"id":"cta-pro","text":"Start trial"}}
{"ts":"2026-12-15T10:00:09.002Z","event":"page_view","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","path":"/signup","referrer":null}
{"ts":"2026-12-15T10:02:44.913Z","event":"purchase","session_id":"5d2f8c1a-7b3e-4f6a-9c0d-2e1b4a3f5c6d","user_id":88123,"amount":49.9,"currency":"BRL","items":["pro-monthly"]}
{"ts":"2026-12-15T10:03:10.550Z","event":"click","session_id":"8e7d6c5b-4a3f-4e2d-8c1b-0a9f8e7d6c5b","path":"/docs","target":{"id":"nav-api","text":"API"}}`;

const config = `{
  "name": "billing-service",
  "version": "2.4.1",
  "port": 8080,
  "debug": false,
  "log_level": "info",
  "database": {
    "host": "db.internal",
    "port": 5432,
    "name": "billing",
    "pool": { "min": 2, "max": 20, "idle_timeout_ms": 30000 }
  },
  "cache": { "host": "cache.internal", "port": 6379, "ttl_seconds": 300 },
  "retry": { "attempts": 3, "backoff_factor": 1.5 },
  "allowed_origins": ["https://app.example.com", "https://admin.example.com"],
  "feature_flags": { "new-checkout": true, "async-invoices": false },
  "maintenance_windows": [],
  "x-request-id-header": "X-Request-Id",
  "metadata": {}
}`;

export const examples: readonly Example[] = [
  { id: 'github', label: 'GitHub user', rootName: 'GitHubUser', text: githubUser },
  { id: 'orders', label: 'E-commerce orders', rootName: 'Order', text: orders },
  { id: 'events', label: 'NDJSON event log', rootName: 'Event', text: eventLog },
  { id: 'config', label: 'Config file', rootName: 'Config', text: config },
];
