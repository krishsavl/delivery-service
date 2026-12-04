# Delivery Slot SaaS

A multi-tenant delivery scheduling service for small businesses. The first build focuses on merchant isolation, availability rules, and bookings that cannot exceed a slot's capacity.

## Current scope

This repository starts the Phase 1 MVP in the project brief. It uses FastAPI, SQLAlchemy 2, PostgreSQL, and a Next.js dashboard / vanilla JavaScript widget planned as separate apps. Merchant registration and bearer-token login are implemented; the dashboard, slot administration, email, and other integrations are future milestones. This is an in-progress starter, not a production service.

## Repository layout

    apps/api/       FastAPI service
    apps/dashboard/ Browser-based merchant dashboard and booking page
    apps/widget/    Framework-free checkout widget (next milestone)
    docs/           Architecture and implementation notes

## Open the dashboard demo

The dashboard and customer booking page work without a database or JavaScript package install. From the dashboard folder, run:

    cd apps/dashboard
    npm start

Open http://localhost:4173. Use the Delivery slots screen to add or close a time, then open the customer booking page and place a demo booking. The demo saves data in this browser's local storage. It is a front-end prototype, not shared or secure merchant storage; do not enter real customer information.

Run the browser booking logic tests with:

    npm test

## Local API setup

Requires Python 3.11+ and PostgreSQL 15+.

    cd apps/api
    py -3.11 -m venv .venv
    .venv\Scripts\Activate.ps1
    python -m pip install -e ".[dev]"
    Copy-Item ../../.env.example .env
    # Edit .env and set DATABASE_URL for your PostgreSQL database.
    alembic revision --autogenerate -m "initial schema"
    alembic upgrade head
    uvicorn app.main:app --reload

Set DATABASE_URL in .env to a local PostgreSQL database before starting. Never commit .env or real credentials. API docs are at http://127.0.0.1:8000/docs.

The API now has merchant registration, login, and a protected current-account endpoint:

    POST /api/v1/auth/register
    POST /api/v1/auth/login
    GET  /api/v1/auth/me

Registration accepts a business name, email, password (at least 12 characters), and an IANA timezone. Login returns a short-lived bearer token. Send it as Authorization: Bearer <access_token> when calling /auth/me. Passwords are hashed with Argon2. In production, set APP_ENV=production and a random APP_SECRET of at least 32 characters.

Run API tests from apps/api with python -m pytest. They use an in-memory SQLite database and do not need PostgreSQL.

## Build sequence

1. API configuration, initial database models, migrations, and merchant signup/login.
2. Authenticated slot management and live availability APIs.
3. Connect the dashboard and customer booking page to the API and add public booking keys.
4. Recurring templates, reminders, widget embedding, deployment, and production hardening.
