import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { prisma } from '../index';
import { Tenant, Customer, Order, Product } from '@prisma/client';

export class ShopifyService {
  private axiosInstance: AxiosInstance | null = null;
  private accessToken: string = '';
  private shopUrl: string = '';

  /**
   * Initialize Shopify API client with store access token
   */
  async initialize(tenant: Tenant) {
    this.accessToken = tenant.accessToken;
    this.shopUrl = tenant.shopUrl;

    this.axiosInstance = axios.create({
      baseURL: `https://${this.shopUrl}/admin/api/2024-01`,
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': this.accessToken,
      },
    });
  }

  /**
   * Generate OAuth authorization URL
   */
  static generateAuthUrl(shopUrl: string, apiKey: string): string {
    const redirectUri = `${process.env.SHOPIFY_APP_URL}/api/shopify/callback`;
    const scope = [
      'read_customers',
      'read_orders',
      'read_products',
      'write_apps',
    ].join(',');

    const params = new URLSearchParams({
      client_id: apiKey,
      scope,
      redirect_uri: redirectUri,
      state: crypto.randomBytes(16).toString('hex'),
    });

    return `https://${shopUrl}/admin/oauth/authorize?${params.toString()}`;
  }

  /**
   * Exchange OAuth code for access token
   */
  static async exchangeCodeForToken(
    shopUrl: string,
    code: string
  ): Promise<string> {
    try {
      const response = await axios.post(
        `https://${shopUrl}/admin/oauth/access_token`,
        {
          client_id: process.env.SHOPIFY_API_KEY,
          client_secret: process.env.SHOPIFY_API_SECRET,
          code,
        }
      );

      return response.data.access_token;
    } catch (error) {
      console.error('Failed to exchange OAuth code:', error);
      throw new Error('Failed to authenticate with Shopify');
    }
  }

  /**
   * Verify webhook HMAC signature (security)
   */
  static verifyWebhookSignature(
    rawBody: string,
    hmacHeader: string
  ): boolean {
    const computed = crypto
      .createHmac('sha256', process.env.SHOPIFY_API_SECRET || '')
      .update(rawBody, 'utf8')
      .digest('base64');

    return computed === hmacHeader;
  }

  /**
   * Fetch all customers from Shopify store (paginated)
   */
  async fetchCustomers(
    tenantId: string,
    limit: number = 250
  ): Promise<{ customers: any[]; hasMore: boolean; cursor?: string }> {
    try {
      const response = await this.axiosInstance?.get('/customers.json', {
        params: { limit },
      });

      const customers = response?.data.customers || [];

      return {
        customers,
        hasMore: customers.length >= limit,
      };
    } catch (error) {
      console.error('Failed to fetch customers from Shopify:', error);
      throw error;
    }
  }

  /**
   * Sync customers from Shopify to database
   */
  async syncCustomers(tenant: Tenant): Promise<number> {
    await this.initialize(tenant);

    let totalSynced = 0;
    let cursor = null;
    let hasMore = true;

    while (hasMore) {
      const { customers, hasMore: moreAvailable } = await this.fetchCustomers(
        tenant.id
      );

      hasMore = moreAvailable;

      for (const shopifyCustomer of customers) {
        try {
          // Upsert customer (create or update)
          await prisma.customer.upsert({
            where: {
              tenantId_shopifyCustomerId: {
                tenantId: tenant.id,
                shopifyCustomerId: shopifyCustomer.id.toString(),
              },
            },
            update: {
              email: shopifyCustomer.email,
              firstName: shopifyCustomer.first_name,
              lastName: shopifyCustomer.last_name,
              phone: shopifyCustomer.phone,
              updatedAt: new Date(),
            },
            create: {
              tenantId: tenant.id,
              shopifyCustomerId: shopifyCustomer.id.toString(),
              email: shopifyCustomer.email,
              firstName: shopifyCustomer.first_name,
              lastName: shopifyCustomer.last_name,
              phone: shopifyCustomer.phone,
              totalSpent: shopifyCustomer.total_spent || 0,
              orderCount: shopifyCustomer.orders_count || 0,
            },
          });

          totalSynced++;
        } catch (error) {
          console.error(
            `Failed to sync customer ${shopifyCustomer.id}:`,
            error
          );
        }
      }
    }

    return totalSynced;
  }

  /**
   * Fetch orders from Shopify (last 90 days by default)
   */
  async fetchOrders(limit: number = 250) {
    try {
      // Get orders from last 90 days
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

      const response = await this.axiosInstance?.get('/orders.json', {
        params: {
          limit,
          created_at_min: ninetyDaysAgo.toISOString(),
          status: 'any',
          fields: 'id,order_number,created_at,total_price,currency,status,financial_status,customer,line_items',
        },
      });

      return response?.data.orders || [];
    } catch (error) {
      console.error('Failed to fetch orders from Shopify:', error);
      throw error;
    }
  }

  /**
   * Sync orders from Shopify to database
   */
  async syncOrders(tenant: Tenant): Promise<number> {
    await this.initialize(tenant);

    let totalSynced = 0;
    const orders = await this.fetchOrders();

    for (const shopifyOrder of orders) {
      try {
        // Find or create customer
        let customer = await prisma.customer.findUnique({
          where: {
            tenantId_shopifyCustomerId: {
              tenantId: tenant.id,
              shopifyCustomerId: shopifyOrder.customer.id.toString(),
            },
          },
        });

        if (!customer) {
          customer = await prisma.customer.create({
            data: {
              tenantId: tenant.id,
              shopifyCustomerId: shopifyOrder.customer.id.toString(),
              email: shopifyOrder.customer.email,
              firstName: shopifyOrder.customer.first_name,
              lastName: shopifyOrder.customer.last_name,
            },
          });
        }

        // Upsert order
        const order = await prisma.order.upsert({
          where: {
            tenantId_shopifyOrderId: {
              tenantId: tenant.id,
              shopifyOrderId: shopifyOrder.id.toString(),
            },
          },
          update: {
            status: shopifyOrder.status,
            financialStatus: shopifyOrder.financial_status,
            totalPrice: parseFloat(shopifyOrder.total_price),
            updatedAt: new Date(),
          },
          create: {
            tenantId: tenant.id,
            customerId: customer.id,
            shopifyOrderId: shopifyOrder.id.toString(),
            orderNumber: shopifyOrder.order_number,
            totalPrice: parseFloat(shopifyOrder.total_price),
            subtotalPrice: parseFloat(shopifyOrder.subtotal_price || 0),
            taxPrice: parseFloat(shopifyOrder.total_tax || 0),
            shippingPrice: parseFloat(shopifyOrder.total_shipping_price_set?.shop_money?.amount || 0),
            currency: shopifyOrder.currency,
            status: shopifyOrder.status,
            financialStatus: shopifyOrder.financial_status,
            createdAt: new Date(shopifyOrder.created_at),
            processedAt: shopifyOrder.processed_at ? new Date(shopifyOrder.processed_at) : null,
          },
        });

        // Sync line items
        for (const lineItem of shopifyOrder.line_items) {
          await prisma.orderLineItem.upsert({
            where: {
              orderId_shopifyLineItemId: {
                orderId: order.id,
                shopifyLineItemId: lineItem.id.toString(),
              },
            },
            update: {},
            create: {
              orderId: order.id,
              shopifyLineItemId: lineItem.id.toString(),
              title: lineItem.title,
              quantity: lineItem.quantity,
              price: parseFloat(lineItem.price),
            },
          });
        }

        totalSynced++;
      } catch (error) {
        console.error(`Failed to sync order ${shopifyOrder.id}:`, error);
      }
    }

    return totalSynced;
  }

  /**
   * Fetch products from Shopify
   */
  async fetchProducts(limit: number = 250) {
    try {
      const response = await this.axiosInstance?.get('/products.json', {
        params: { limit },
      });

      return response?.data.products || [];
    } catch (error) {
      console.error('Failed to fetch products from Shopify:', error);
      throw error;
    }
  }

  /**
   * Sync products from Shopify to database
   */
  async syncProducts(tenant: Tenant): Promise<number> {
    await this.initialize(tenant);

    let totalSynced = 0;
    const products = await this.fetchProducts();

    for (const shopifyProduct of products) {
      try {
        await prisma.product.upsert({
          where: {
            tenantId_shopifyProductId: {
              tenantId: tenant.id,
              shopifyProductId: shopifyProduct.id.toString(),
            },
          },
          update: {
            title: shopifyProduct.title,
            description: shopifyProduct.body_html,
            variantCount: shopifyProduct.variants?.length || 1,
            updatedAt: new Date(),
          },
          create: {
            tenantId: tenant.id,
            shopifyProductId: shopifyProduct.id.toString(),
            title: shopifyProduct.title,
            description: shopifyProduct.body_html,
            variantCount: shopifyProduct.variants?.length || 1,
            imageUrl: shopifyProduct.image?.src,
            publishedAt: shopifyProduct.published_at ? new Date(shopifyProduct.published_at) : null,
          },
        });

        totalSynced++;
      } catch (error) {
        console.error(`Failed to sync product ${shopifyProduct.id}:`, error);
      }
    }

    return totalSynced;
  }
}

export default new ShopifyService();