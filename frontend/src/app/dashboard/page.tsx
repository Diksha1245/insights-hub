'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface MetricsData {
  totalCustomers: number;
  totalOrders: number;
  totalRevenue: number;
  avgOrderValue: number;
}

interface RevenueTrendData {
  date: string;
  revenue: number;
  order_count: number;
}

interface TopCustomer {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  totalSpent: number;
  orderCount: number;
}

interface OrderStatus {
  status: string;
  count: number;
}

export default function Dashboard() {
  const searchParams = useSearchParams();
  const tenantId = searchParams.get('tenant');

  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<MetricsData | null>(null);
  const [revenueTrend, setRevenueTrend] = useState<RevenueTrendData[]>([]);
  const [topCustomers, setTopCustomers] = useState<TopCustomer[]>([]);
  const [orderStatus, setOrderStatus] = useState<OrderStatus[]>([]);
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  // Fetch all dashboard data
  useEffect(() => {
    if (!tenantId) return;

    const fetchDashboardData = async () => {
      try {
        const headers = {
          'x-tenant-id': tenantId,
          'Content-Type': 'application/json',
        };

        // Fetch metrics
        const metricsRes = await fetch(`${apiUrl}/api/insights/summary`, { headers });
        if (metricsRes.ok) {
          const data = await metricsRes.json();
          setMetrics(data.metrics);
        }

        // Fetch revenue trend
        const trendRes = await fetch(`${apiUrl}/api/insights/revenue-trend?days=30`, { headers });
        if (trendRes.ok) {
          const data = await trendRes.json();
          setRevenueTrend(data.trend);
        }

        // Fetch top customers
        const customersRes = await fetch(`${apiUrl}/api/insights/top-customers`, { headers });
        if (customersRes.ok) {
          const data = await customersRes.json();
          setTopCustomers(data.customers);
        }

        // Fetch order status
        const statusRes = await fetch(`${apiUrl}/api/insights/order-status`, { headers });
        if (statusRes.ok) {
          const data = await statusRes.json();
          setOrderStatus(data.distribution);
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();

    // Refresh every 30 seconds
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, [tenantId]);

  if (!tenantId) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-xl text-gray-600">No tenant found. Please install the app first.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-xl text-gray-600">Loading dashboard...</p>
      </div>
    );
  }

  const COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600 mt-2">Real-time insights from your Shopify store</p>
        </div>

        {/* KPI Cards */}
        {metrics && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <MetricCard
              title="Total Customers"
              value={metrics.totalCustomers}
              icon="👥"
            />
            <MetricCard
              title="Total Orders"
              value={metrics.totalOrders}
              icon="📦"
            />
            <MetricCard
              title="Total Revenue"
              value={`$${metrics.totalRevenue.toFixed(2)}`}
              icon="💰"
            />
            <MetricCard
              title="Avg Order Value"
              value={`$${metrics.avgOrderValue.toFixed(2)}`}
              icon="📊"
            />
          </div>
        )}

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Revenue Trend */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4">Revenue Trend (Last 30 Days)</h2>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={revenueTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  dot={{ fill: '#0ea5e9', r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Order Status Distribution */}
          <div className="bg-white p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4">Order Status Distribution</h2>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={orderStatus}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label
                >
                  {orderStatus.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Customers Table */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4">Top 5 Customers</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200">
                <tr>
                  <th className="text-left py-3 px-4 font-semibold text-gray-700">Email</th>
                  <th className="text-left py-3 px-4 font-semibold text-gray-700">Name</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-700">Total Spent</th>
                  <th className="text-right py-3 px-4 font-semibold text-gray-700">Orders</th>
                </tr>
              </thead>
              <tbody>
                {topCustomers.map((customer) => (
                  <tr key={customer.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 px-4 text-gray-900">{customer.email}</td>
                    <td className="py-3 px-4 text-gray-900">
                      {customer.firstName} {customer.lastName}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900 font-semibold">
                      ${customer.totalSpent.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900">
                      {customer.orderCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Last Updated */}
        <div className="mt-8 text-center text-gray-500 text-sm">
          Last updated: {new Date().toLocaleString()}
          <br />
          <span className="text-xs">Dashboard auto-refreshes every 30 seconds</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Metric Card Component
 */
interface MetricCardProps {
  title: string;
  value: string | number;
  icon: string;
}

function MetricCard({ title, value, icon }: MetricCardProps) {
  return (
    <div className="bg-white p-6 rounded-lg shadow hover:shadow-lg transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-gray-600 text-sm font-medium">{title}</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{value}</p>
        </div>
        <span className="text-4xl">{icon}</span>
      </div>
    </div>
  );
}