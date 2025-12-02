# Xeno FDE Internship: Multi-Tenant Shopify Data Ingestion & Insights Service

> A production-ready SaaS platform for enterprise retailers to onboard, integrate, and analyze their Shopify customer data.

## 📋 Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+
- Shopify development store (free)
- GitHub account (for deployment)

### Installation

```bash
# Clone & setup backend
git clone <your-repo>
cd backend
npm install
cp .env.example .env

# Setup database
npx prisma migrate dev --name init
npx prisma db seed

# Start backend
npm run dev  # runs on http://localhost:3001

# In another terminal, setup frontend
cd ../frontend
npm install
cp .env.local.example .env.local

# Start frontend
npm run dev  # runs on http://localhost:3000
```

### Environment Variables

**Backend (.env)**
```
DATABASE_URL=postgresql://user:password@localhost:5432/xeno_fde
SHOPIFY_API_KEY=your_shopify_api_key
SHOPIFY_API_SECRET=your_shopify_api_secret
SHOPIFY_APP_URL=http://localhost:3001
NODE_ENV=development
PORT=3001
JWT_SECRET=your_jwt_secret_key
NEXTAUTH_SECRET=your_nextauth_secret
```

**Frontend (.env.local)**
```
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your_nextauth_secret
```

## 🏗️ Architecture

### High-Level Flow
```
1. Merchant clicks "Install" on dashboard
2. Redirected to Shopify OAuth consent screen
3. Merchant authorizes → gets access token
4. Backend stores token with tenant_id
5. Background job syncs Shopify data
6. Dashboard displays real-time insights
7. Webhooks keep data synchronized
```

### Tech Stack
- **Frontend**: Next.js 14 + TypeScript + Recharts
- **Backend**: Express.js + Node.js
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: NextAuth.js (email + Shopify)
- **Deployment**: Railway.app or Render

## 📊 Supported Data Models

### Tenants (Multi-Tenancy)
```
- Tenant ID (unique identifier per store)
- Shop URL (Shopify store domain)
- Access Token (Shopify API token)
- Installation Date
```

### Customers
```
- Customer ID (from Shopify)
- Email
- Name
- Phone
- Total Spend
- Order Count
- Tags
```

### Orders
```
- Order ID (from Shopify)
- Customer Reference
- Order Date
- Status (pending, completed, cancelled)
- Total Price
- Currency
- Line Items
- Shipping Address
```

### Products
```
- Product ID (from Shopify)
- Title
- Description
- Price Range
- Variants Count
- Created At
- Updated At
```

### Events (Bonus)
```
- Cart Abandoned
- Checkout Started
- Payment Failed
- Order Completed
```

## 🔐 Multi-Tenancy & Security

### Data Isolation Strategy
- **Shared Schema**: Single database, multiple tenants
- **Row-Level Security (RLS)**: PostgreSQL enforces tenant isolation
- **Tenant Middleware**: Every request validates tenant ownership
- **No Cross-Tenant Data Access**: Even admins can't see other tenants' data

### Authentication
- **Email-based**: NextAuth.js handles user sessions
- **Shopify OAuth**: Secure token exchange
- **JWT Tokens**: Backend-to-frontend communication

## 📡 API Endpoints

### Shopify Integration
```
POST   /api/shopify/install         → Start OAuth flow
GET    /api/shopify/callback        → OAuth callback handler
POST   /api/shopify/webhooks        → Webhook endpoint
GET    /api/shopify/status          → Check installation status
```

### Insights & Metrics
```
GET    /api/insights/summary        → KPI cards (total customers, orders, revenue)
GET    /api/insights/orders         → Orders with date filtering
GET    /api/insights/top-customers  → Top 5 customers by spend
GET    /api/insights/revenue-trend  → Revenue over time
GET    /api/insights/products       → Top products by orders
```

### Tenant Management
```
GET    /api/tenants/me              → Current tenant info
POST   /api/tenants/configure       → Store-specific settings
GET    /api/tenants/sync-status     → Last sync timestamp
```

## 🗂️ Project Structure

```
xeno-fde/
├── backend/
│   ├── src/
│   │   ├── middleware/
│   │   │   ├── tenantMiddleware.ts
│   │   │   ├── authMiddleware.ts
│   │   │   └── errorHandler.ts
│   │   ├── routes/
│   │   │   ├── shopify.ts
│   │   │   ├── insights.ts
│   │   │   └── tenants.ts
│   │   ├── services/
│   │   │   ├── ShopifyService.ts
│   │   │   ├── DataIngestionService.ts
│   │   │   └── TenantService.ts
│   │   ├── jobs/
│   │   │   ├── syncScheduler.ts
│   │   │   └── webhookProcessor.ts
│   │   ├── utils/
│   │   │   ├── logger.ts
│   │   │   ├── errors.ts
│   │   │   └── validators.ts
│   │   └── index.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── tests/
│   │   ├── tenancy.test.ts
│   │   ├── shopify.test.ts
│   │   └── insights.test.ts
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx
│   │   │   ├── onboarding/
│   │   │   │   └── page.tsx
│   │   │   ├── auth/
│   │   │   │   └── signin/page.tsx
│   │   │   └── api/
│   │   │       └── auth/
│   │   │           └── [...nextauth].ts
│   │   ├── components/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── MetricsCard.tsx
│   │   │   ├── OrdersChart.tsx
│   │   │   ├── TopCustomers.tsx
│   │   │   ├── RevenueTrend.tsx
│   │   │   └── Navbar.tsx
│   │   ├── hooks/
│   │   │   ├── useInsights.ts
│   │   │   └── useTenant.ts
│   │   ├── utils/
│   │   │   ├── api.ts
│   │   │   └── formatters.ts
│   │   └── types/
│   │       └── index.ts
│   └── package.json
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DB_SCHEMA.md
│   ├── API_REFERENCE.md
│   └── DEPLOYMENT.md
│
└── docker-compose.yml
```

## 🚀 Deployment

### Railway.app (Recommended)
1. Push code to GitHub
2. Connect repo to Railway
3. Set environment variables
4. Deploy with one click

### Render.com
1. Connect GitHub repo
2. Create PostgreSQL database
3. Set environment variables
4. Auto-deploys on git push

### Vercel (Frontend) + Railway (Backend)
- Deploy frontend on Vercel
- Deploy backend on Railway
- Point frontend API calls to Railway URL

## 🧪 Testing Multi-Tenancy

```bash
# Test with Store 1
curl -H "x-tenant-id: store-1" http://localhost:3001/api/insights/summary

# Test with Store 2
curl -H "x-tenant-id: store-2" http://localhost:3001/api/insights/summary

# Verify isolation: Store 1 should only see its own data
```

## 📈 Key Features Implemented

✅ Multi-tenant architecture with data isolation
✅ Shopify OAuth 2.0 integration
✅ Real-time webhook processing
✅ Comprehensive insights dashboard
✅ Email authentication
✅ Background data sync (cron jobs)
✅ Row-Level Security (PostgreSQL RLS)
✅ Production-ready error handling
✅ API rate limiting
✅ Data validation & sanitization

## 🔄 Data Sync Strategy

### On Installation
- Fetch all historical customers (paginated)
- Fetch last 90 days of orders
- Fetch all products

### Real-Time Sync
- Webhooks for new orders, customer updates
- Runs every 6 hours (configurable)
- Exponential backoff on failures

### Retry Logic
```
Attempt 1: Immediate
Attempt 2: 30 seconds
Attempt 3: 2 minutes
Attempt 4: 10 minutes
Attempt 5: 1 hour
```

## 🛡️ Security Considerations

1. **HMAC Verification**: All Shopify webhooks verified
2. **HTTPS Only**: Production deployment enforces TLS
3. **Token Rotation**: Consider implementing token refresh
4. **Rate Limiting**: 100 requests/minute per tenant
5. **SQL Injection Prevention**: Using Prisma ORM (parameterized queries)
6. **XSS Protection**: Next.js built-in CSP headers
7. **CSRF Protection**: NextAuth.js handles CSRF tokens

## 📊 Performance Optimizations

- Database indexing on `tenantId` for fast queries
- Pagination for large datasets (orders, customers)
- Caching frequently accessed metrics (1-hour TTL)
- Batch webhook processing
- Connection pooling (Prisma PgBouncer support)

## 🐛 Known Limitations

1. **Batch Operations**: Shopify API limits to 100 items per request (handled with pagination)
2. **Webhook Delivery**: Shopify webhooks not guaranteed exactly-once (implemented idempotency)
3. **Historical Data**: Only syncs last 90 days on initial install (can be customized)
4. **Real-Time Updates**: Dashboard refreshes every 30 seconds (WebSocket not implemented)
5. **Custom Events**: Cart abandonment requires additional Shopify app permissions

## 🔮 Future Enhancements

- [ ] WebSocket for real-time dashboard updates
- [ ] Advanced analytics (cohort analysis, RFM segmentation)
- [ ] Custom event tracking
- [ ] Multi-language support
- [ ] Dark mode UI
- [ ] Advanced permission management
- [ ] Audit logs for compliance
- [ ] Data export (CSV, PDF)
- [ ] Predictive analytics (ML models)
- [ ] Slack/Email notifications

## 📞 Support & Questions

For issues:
1. Check `/docs` folder for detailed documentation
2. Review GitHub issues
3. Check Shopify API docs: https://shopify.dev/docs

## 📝 License

MIT

---

**Built with ❤️ for Xeno FDE Internship**
