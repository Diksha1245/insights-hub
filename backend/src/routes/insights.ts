
// backend/src/routes/insights.ts
// Dashboard metrics and analytics endpoints

import { Router, Response } from 'express';
import { prisma } from '../index';
import { AuthenticatedRequest } from '../middleware/tenantMiddleware';

const router = Router();

/**
 * GET /api/insights/summary
 * KPI cards: Total customers, orders, revenue, average order value
 */
router.get('/summary', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;

    // Get metrics
    const [customerCount, orderCount, totalRevenue, avgOrderValue] = await Promise.all([
      prisma.customer.count({
        where: { tenantId },
      }),
      prisma.order.count({
        where: { tenantId, status: 'completed' },
      }),
      prisma.order.aggregate({
        where: { tenantId, status: 'completed' },
        _sum: { totalPrice: true },
      }),
      prisma.order.aggregate({
        where: { tenantId, status: 'completed' },
        _avg: { totalPrice: true },
      }),
    ]);

    res.json({
      metrics: {
        totalCustomers: customerCount,
        totalOrders: orderCount,
        totalRevenue: totalRevenue._sum.totalPrice || 0,
        avgOrderValue: Math.round((avgOrderValue._avg.totalPrice || 0) * 100) / 100,
      },
    });
  } catch (error) {
    console.error('Summary metrics error:', error);
    res.status(500).json({ error: 'Failed to fetch summary metrics' });
  }
});

/**
 * GET /api/insights/orders
 * Orders data with date range filtering
 * ?startDate=2025-01-01&endDate=2025-12-31&status=completed&limit=50&offset=0
 */
router.get('/orders', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;
    const {
      startDate,
      endDate,
      status,
      limit = '50',
      offset = '0',
    } = req.query;

    // Build query conditions
    const where: any = { tenantId };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt.gte = new Date(startDate as string);
      }
      if (endDate) {
        const end = new Date(endDate as string);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }

    if (status) {
      where.status = status;
    }

    // Fetch orders with customer info
    const orders = await prisma.order.findMany({
      where,
      include: {
        customer: {
          select: { email: true, firstName: true, lastName: true },
        },
        lineItems: true,
      },
      orderBy: { createdAt: 'desc' },
      take: parseInt(limit as string),
      skip: parseInt(offset as string),
    });

    const total = await prisma.order.count({ where });

    res.json({
      orders,
      pagination: {
        total,
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
        hasMore: parseInt(offset as string) + parseInt(limit as string) < total,
      },
    });
  } catch (error) {
    console.error('Orders query error:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

/**
 * GET /api/insights/top-customers
 * Top 5 customers by total spend
 */
router.get('/top-customers', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;

    const topCustomers = await prisma.customer.findMany({
      where: { tenantId },
      orderBy: { totalSpent: 'desc' },
      take: 5,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        totalSpent: true,
        orderCount: true,
      },
    });

    res.json({ customers: topCustomers });
  } catch (error) {
    console.error('Top customers error:', error);
    res.status(500).json({ error: 'Failed to fetch top customers' });
  }
});

/**
 * GET /api/insights/revenue-trend
 * Revenue over time (daily/weekly aggregation)
 * ?granularity=daily&days=30
 */
router.get('/revenue-trend', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;
    const { granularity = 'daily', days = '30' } = req.query;

    const daysInt = parseInt(days as string);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysInt);

    // Raw SQL for date grouping (more efficient)
    const trend = await prisma.$queryRaw`
      SELECT 
        DATE(created_at) as date,
        SUM(total_price) as revenue,
        COUNT(*) as order_count
      FROM "Order"
      WHERE tenant_id = ${tenantId}
        AND status = 'completed'
        AND created_at >= ${startDate}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    res.json({ trend });
  } catch (error) {
    console.error('Revenue trend error:', error);
    res.status(500).json({ error: 'Failed to fetch revenue trend' });
  }
});

/**
 * GET /api/insights/order-status
 * Order distribution by status (pie chart data)
 */
router.get('/order-status', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;

    const distribution = await prisma.order.groupBy({
      by: ['status'],
      where: { tenantId },
      _count: true,
      orderBy: { _count: { status: 'desc' } },
    });

    const formatted = distribution.map(item => ({
      status: item.status,
      count: item._count,
      percentage: 0, // Will be calculated on frontend
    }));

    res.json({ distribution: formatted });
  } catch (error) {
    console.error('Order status error:', error);
    res.status(500).json({ error: 'Failed to fetch order status distribution' });
  }
});

/**
 * GET /api/insights/customer-acquisition
 * New customers over time
 * ?days=30
 */
router.get('/customer-acquisition', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;
    const { days = '30' } = req.query;

    const daysInt = parseInt(days as string);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysInt);

    const acquisition = await prisma.$queryRaw`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as new_customers
      FROM "Customer"
      WHERE tenant_id = ${tenantId}
        AND created_at >= ${startDate}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    res.json({ acquisition });
  } catch (error) {
    console.error('Customer acquisition error:', error);
    res.status(500).json({ error: 'Failed to fetch customer acquisition data' });
  }
});

/**
 * GET /api/insights/products
 * Top products by orders
 */
router.get('/products', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;
    const { limit = '5' } = req.query;

    const topProducts = await prisma.product.findMany({
      where: { tenantId },
      orderBy: { totalOrders: 'desc' },
      take: parseInt(limit as string),
      select: {
        id: true,
        title: true,
        totalOrders: true,
        totalQuantity: true,
        minPrice: true,
        maxPrice: true,
      },
    });

    res.json({ products: topProducts });
  } catch (error) {
    console.error('Products error:', error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

/**
 * GET /api/insights/custom-metrics
 * Advanced metrics for your dashboard
 */
router.get('/custom-metrics', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tenantId } = req;

    // Calculate various metrics
    const [
      repeatCustomerCount,
      totalProductVariants,
      cancelledOrders,
      refundedOrders,
      avgCustomerOrderValue,
    ] = await Promise.all([
      // Repeat customers (ordered more than once)
      prisma.customer.count({
        where: {
          tenantId,
          orderCount: { gt: 1 },
        },
      }),

      // Total product variants
      prisma.$queryRaw`
        SELECT SUM(variant_count) as total
        FROM "Product"
        WHERE tenant_id = ${tenantId}
      `,

      // Cancelled orders
      prisma.order.count({
        where: { tenantId, status: 'cancelled' },
      }),

      // Refunded orders
      prisma.order.count({
        where: { tenantId, financialStatus: 'refunded' },
      }),

      // Average spend per customer
      prisma.$queryRaw`
        SELECT AVG(total_spent) as avg_spend
        FROM "Customer"
        WHERE tenant_id = ${tenantId}
      `,
    ]);

    res.json({
      customMetrics: {
        repeatCustomerCount,
        totalProductVariants: (totalProductVariants as any)[0]?.total || 0,
        cancelledOrders,
        refundedOrders,
        avgCustomerOrderValue: Math.round(((avgCustomerOrderValue as any)[0]?.avg_spend || 0) * 100) / 100,
      },
    });
  } catch (error) {
    console.error('Custom metrics error:', error);
    res.status(500).json({ error: 'Failed to fetch custom metrics' });
  }
});

export default router;