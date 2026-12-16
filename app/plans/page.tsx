import React from "react";
import Link from "next/link";

export default function PlansPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold tracking-tight mb-3">Plans &amp; Pricing</h1>
        <p className="text-base text-gray-500">
          Choose a plan that fits your event and ticketing workflow.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-semibold mb-2">Starter</h2>
            <p className="text-sm text-gray-500 mb-4">For small community meetups and free events.</p>
            <p className="text-3xl font-bold mb-6">$0</p>
          </div>
          <Link
            href="/auth/signup"
            className="inline-flex justify-center rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            Get Started
          </Link>
        </div>

        <div className="rounded-2xl border-2 border-indigo-600 p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-semibold mb-2">Pro Organizer</h2>
            <p className="text-sm text-gray-500 mb-4">For growing events with custom check-in and analytics.</p>
            <p className="text-3xl font-bold mb-6">$29/mo</p>
          </div>
          <Link
            href="/auth/signup"
            className="inline-flex justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Start Pro
          </Link>
        </div>

        <div className="rounded-2xl border p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-semibold mb-2">Enterprise</h2>
            <p className="text-sm text-gray-500 mb-4">Dedicated support, SLAs, and custom integrations.</p>
            <p className="text-3xl font-bold mb-6">Custom</p>
          </div>
          <Link
            href="/zkorg"
            className="inline-flex justify-center rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50"
          >
            Open Organizer Portal
          </Link>
        </div>
      </div>
    </main>
  );
}
