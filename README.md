# PTO Vacation Tracker

A modern, intuitive multi-user web application for planning and tracking paid time off (PTO), federal holidays, and floating holidays. Easily visualize your time off schedule across profiles, manage observed federal holidays, spend floating holiday hours, and monitor remaining balances throughout the year.

## Overview

PTO Vacation Tracker helps you plan vacation days for any year from 2026 to 2035. It provides an interactive calendar interface with click-to-cycle PTO and floating holiday selection, automatic US federal holiday calculation, half-day tracking, and real-time balance calculations. All user profiles, settings, and selected days are persisted server-side in a lightweight flat JSON file (`pto-data.json`) served by a zero-dependency Node.js backend—no external database required.

## Features

### Multi-User & Persistence
- **Profile Switcher**: Create, switch between, and delete user profiles directly from the top bar (no passwords or logins—designed for trusted household/LAN use).
- **Per-User Settings & Schedules**: Each profile independently stores its own annual PTO hours, daily work hours, dark mode preference, floating holiday preferences, and selected days.
- **Flat-File Server Storage**: Data is persisted atomically to `/data/pto-data.json` via a lightweight built-in Node.js server (`server/index.mjs`).

### Core Functionality
- **Interactive Calendar View (Click-to-Cycle)**: Click any non-holiday date to cycle through:
  1. **Vacation Day (Blue)** — deducts from your regular PTO balance
  2. **Floating Holiday (Purple)** — deducts from your Floating Holiday Bank (when floating hours are available)
  3. **Cleared** — deselects the day
- **Multi-Year Planning**: Plan time off for any year from 2026 to 2035 with automatic US federal holiday calculation.
- **Half-Day Support**: Toggle any selected PTO or floating holiday day between full-day and half-day in the Selected Time Off list.
- **Federal Holiday Management**: Automatically calculated US federal holidays that can be toggled on/off; observed holidays appear in green and don't count against PTO.
- **Weekend Floating Holidays**: Automatically awards 8 floating hours when a federal holiday falls on a Saturday or Sunday, with per-holiday checkboxes so each user can exclude weekend holidays their employer doesn't observe.
- **PTO Summary Dashboard**: Real-time tracking of total, used, and remaining PTO hours alongside a dedicated Floating Holiday Bank (`remaining / total hrs left` and `hrs used`).
- **CSV Export & Import**: Export or restore a profile's schedule as a CSV file (`Date`, `Is Federal Holiday`, `Is Half Day`, `Is Floating Holiday`).

## Technology Stack

- **Frontend**: React 18, TypeScript 5, Vite 5, Tailwind CSS 3, Lucide React
- **Backend**: Zero-dependency Node.js HTTP server (`server/index.mjs`) using `node:http` and `node:fs/promises`
- **Storage**: Single flat JSON file (`DATA_FILE`, default `./data/pto-data.json` locally or `/data/pto-data.json` in Docker) with serialized atomic writes
- **Container**: Multi-stage `node:20-alpine` Docker image with `/healthz` health check

## Local Development

### Prerequisites
- Node.js 20+
- npm

### Running Locally
1. Install dependencies:
   ```bash
   npm ci
   ```
2. Start the backend API server (serves `/api/*` and writes to `./data/pto-data.json`):
   ```bash
   npm run server
   ```
3. In another terminal, start the Vite dev server (proxies `/api` to `http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Open the local URL shown by Vite (typically `http://localhost:5173`).

### Development Commands
- `npm run dev` — Start Vite development server
- `npm run server` — Start Node flat-file API & static server (default port `3000`)
- `npm run build` — Build production frontend bundle to `dist/`
- `npm run lint` — Run ESLint
- `npm run typecheck` — Check TypeScript types

## API Endpoints

- `GET /healthz` — Health check (`200 OK`)
- `GET /api/users` — List all user profiles (`{ users: [{ id, name }] }`)
- `POST /api/users` — Create a profile (`{ name }`)
- `GET /api/users/:id` — Fetch a profile's settings and selected days
- `PUT /api/users/:id` — Save a profile's settings and selected days
- `DELETE /api/users/:id` — Delete a profile

## Docker Deployment

### Using Docker Compose
1. Build and start the container:
   ```bash
   docker compose up -d --build
   ```
   *(Default port is `8089`; override with `PORT=8080 docker compose up -d`. Data is persisted to `./data:/data`.)*
2. Access the application at `http://localhost:8089`.
3. Stop the container:
   ```bash
   docker compose down
   ```

### Environment Variables
| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` (inside container) | HTTP port the Node server listens on |
| `DATA_FILE` | `/data/pto-data.json` (in Docker) | Path to the persistent flat JSON file |
| `DIST_DIR` | `./dist` | Path to the built Vite static assets |

## License

This project is provided as-is for personal use.
