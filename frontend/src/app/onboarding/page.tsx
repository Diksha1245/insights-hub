
// frontend/src/app/onboarding/page.tsx
// Shopify store installation onboarding

'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Onboarding() {
  const router = useRouter();
  const [shopUrl, setShopUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Validate shop URL
      let normalizedUrl = shopUrl.trim().toLowerCase();
      if (!normalizedUrl.includes('.myshopify.com')) {
        normalizedUrl += '.myshopify.com';
      }

      // Get OAuth URL from backend
      const response = await fetch(
        `${apiUrl}/api/shopify/install?shop=${normalizedUrl}`
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || 'Failed to initialize installation');
      }

      const data = await response.json();
      
      // Redirect to Shopify OAuth
      if (data.authUrl) {
        window.location.href = data.authUrl;
      } else {
        throw new Error('No authorization URL provided');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Installation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-2xl p-8 max-w-md w-full">
        {/* Logo/Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">🚀 Xeno</h1>
          <p className="text-gray-600">Shopify Data Insights</p>
        </div>

        {/* Install Form */}
        <form onSubmit={handleInstall} className="space-y-6">
          <div>
            <label htmlFor="shopUrl" className="block text-sm font-semibold text-gray-700 mb-2">
              Your Shopify Store URL
            </label>
            <div className="flex items-center border-2 border-gray-300 rounded-lg overflow-hidden focus-within:border-blue-500 transition">
              <input
                id="shopUrl"
                type="text"
                placeholder="your-store"
                value={shopUrl}
                onChange={(e) => setShopUrl(e.target.value)}
                disabled={loading}
                className="flex-1 px-4 py-3 outline-none bg-transparent"
              />
              <span className="px-4 text-gray-500 font-medium">.myshopify.com</span>
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Enter just the store name (e.g., "my-fashion-store")
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={!shopUrl || loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-semibold py-3 rounded-lg transition-colors"
          >
            {loading ? 'Redirecting to Shopify...' : 'Connect Shopify Store'}
          </button>
        </form>

        {/* Info Section */}
        <div className="mt-8 pt-8 border-t border-gray-200">
          <h3 className="font-semibold text-gray-900 mb-4">What you'll get:</h3>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center">
              <span className="text-green-500 mr-2">✓</span>
              Real-time customer insights
            </li>
            <li className="flex items-center">
              <span className="text-green-500 mr-2">✓</span>
              Order analytics & trends
            </li>
            <li className="flex items-center">
              <span className="text-green-500 mr-2">✓</span>
              Revenue tracking
            </li>
            <li className="flex items-center">
              <span className="text-green-500 mr-2">✓</span>
              Top customer identification
            </li>
          </ul>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-xs text-gray-500">
          <p>
            Your data is secured with Shopify's OAuth 2.0
          </p>
        </div>
      </div>
    </div>
  );
}