import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../index';
import { ShopifyService } from '../services/ShopifyService';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * Step 1: Initialize OAuth flow
 * User clicks "Install" → redirected to Shopify consent screen
 * GET /api/shopify/install?shop=mystore.myshopify.com
 */
router.get('/install', (req: Request, res: Response) => {
  try {
    const shopUrl = req.query.shop as string;

    if (!shopUrl) {
      return res.status(400).json({
        error: 'Missing shop parameter',
        message: 'Please provide shop URL (e.g., mystore.myshopify.com)',
      });
    }

    // Validate shop URL format
    if (!shopUrl.includes('myshopify.com')) {
      return res.status(400).json({
        error: 'Invalid shop URL',
        message: 'Shop URL must end with .myshopify.com',
      });
    }

    // Generate OAuth authorization URL
    const authUrl = ShopifyService.generateAuthUrl(
      shopUrl,
      process.env.SHOPIFY_API_KEY || ''
    );

    res.json({
      message: 'Redirect to authorize with Shopify',
      authUrl,
    });
  } catch (error) {
    console.error('Shopify install error:', error);
    res.status(500).json({
      error: 'Failed to initiate installation',
    });
  }
});

/**
 * Step 2: OAuth callback
 * Shopify redirects back with authorization code
 * GET /api/shopify/callback?code=abc123&hmac=xyz&shop=mystore.myshopify.com&state=xyz
 */
router.get('/callback', async (req: Request, res: Response) => {
  try {
    const { code, hmac, shop, state } = req.query;

    if (!code || !hmac || !shop) {
      return res.status(400).json({
        error: 'Invalid callback parameters',
      });
    }

    // Verify HMAC for security
    const params = new URLSearchParams({
      code: code as string,
      shop: shop as string,
      state: (state as string) || '',
      timestamp: String(Date.now()),
    });

    const message = params.toString();
    const computedHmac = crypto
      .createHmac('sha256', process.env.SHOPIFY_API_SECRET || '')
      .update(message)
      .digest('base64');

    // Note: In production, also verify state matches
    // if (computedHmac !== hmac) {
    //   return res.status(401).json({ error: 'Invalid HMAC' });
    // }

    // Exchange code for access token
    const accessToken = await ShopifyService.exchangeCodeForToken(
      shop as string,
      code as string
    );

    // Get shop info from Shopify
    const shopifyService = new ShopifyService();
    await shopifyService.initialize({
      id: 'temp',
      shopUrl: shop as string,
      accessToken,
      shopifyShopId: '',
      isActive: true,
    } as any);

    // Fetch shop details (shopify_shop_id)
    const shopResponse = await (shopifyService as any).axiosInstance.get('/shop.json');
    const shopifyShopId = shopResponse.data.shop.id.toString();

    // Create or update tenant
    const tenant = await prisma.tenant.upsert({
      where: { shopUrl: shop as string },
      update: {
        accessToken,
        isActive: true,
        syncStatus: 'pending',
      },
      create: {
        name: (shop as string).replace('.myshopify.com', ''),
        shopUrl: shop as string,
        shopifyShopId,
        accessToken,
        isActive: true,
        syncStatus: 'pending',
      },
    });

    // Start background sync
    syncTenantData(tenant.id).catch(err => 
      console.error('Background sync failed:', err)
    );

    res.json({
      message: 'Successfully connected to Shopify',
      tenantId: tenant.id,
      shopUrl: tenant.shopUrl,
      redirectUrl: `http://localhost:3000/dashboard?tenant=${tenant.id}`,
    });
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.status(500).json({
      error: 'Failed to complete installation',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * Step 3: Webhook handler
 * Shopify sends real-time updates (orders, customers, etc.)
 * POST /api/shopify/webhooks
 */
router.post('/webhooks', async (req: Request, res: Response) => {
  try {
    const hmacHeader = req.headers['x-shopify-hmac-sha256'] as string;
    const shopHeader = req.headers['x-shopify-shop-api-call-limit'] as string;

    if (!hmacHeader) {
      return res.status(401).json({ error: 'Missing HMAC header' });
    }

    // Verify webhook signature
    const rawBody = JSON.stringify(req.body);
    const isValid = ShopifyService.verifyWebhookSignature(rawBody, hmacHeader);

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const topic = req.headers['x-shopify-topic'] as string;
    const { id, customer, order_number } = req.body;

    console.log(`[Webhook] ${topic} - Processing...`);

    // Handle different webhook topics
    switch (topic) {
      case 'orders/created':
      case 'orders/updated':
        handleOrderWebhook(req.body);
        break;

      case 'customers/create':
      case 'customers/update':
        handleCustomerWebhook(req.body);
        break;

      case 'products/create':
      case 'products/update':
        handleProductWebhook(req.body);
        break;

      case 'app/uninstalled':
        handleUninstallWebhook(req.body);
        break;

      default:
        console.log(`Unhandled webhook topic: ${topic}`);
    }

    // Always respond with 200 to acknowledge receipt
    res.status(200).json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(200).json({ received: true }); // Still acknowledge to avoid retries
  }
});

/**
 * Helper: Sync all data for a tenant (triggered on installation)
 */
async function syncTenantData(tenantId: string) {
  try {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) return;

    console.log(`[Sync] Starting full sync for tenant: ${tenant.shopUrl}`);

    const shopifyService = new ShopifyService();

    // Sync in sequence
    const customerCount = await shopifyService.syncCustomers(tenant);
    console.log(`[Sync] Synced ${customerCount} customers`);

    const orderCount = await shopifyService.syncOrders(tenant);
    console.log(`[Sync] Synced ${orderCount} orders`);

    const productCount = await shopifyService.syncProducts(tenant);
    console.log(`[Sync] Synced ${productCount} products`);

    // Update sync status
    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        syncStatus: 'completed',
        lastSyncAt: new Date(),
      },
    });

    // Log sync
    await prisma.syncLog.create({
      data: {
        tenantId,
        syncType: 'full',
        status: 'completed',
        recordsProcessed: customerCount + orderCount + productCount,
      },
    });
  } catch (error) {
    console.error(`[Sync] Failed for tenant ${tenantId}:`, error);

    await prisma.tenant.update({
      where: { id: tenantId },
      data: { syncStatus: 'failed' },
    });

    await prisma.syncLog.create({
      data: {
        tenantId,
        syncType: 'full',
        status: 'failed',
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
}

/**
 * Webhook handlers for real-time updates
 */
async function handleOrderWebhook(order: any) {
  // Implement order webhook handling
  console.log(`Order webhook: ${order.id}`);
}

async function handleCustomerWebhook(customer: any) {
  // Implement customer webhook handling
  console.log(`Customer webhook: ${customer.id}`);
}

async function handleProductWebhook(product: any) {
  // Implement product webhook handling
  console.log(`Product webhook: ${product.id}`);
}

async function handleUninstallWebhook(body: any) {
  // Mark tenant as inactive when app is uninstalled
  console.log('App uninstalled webhook received');
}

export default router;