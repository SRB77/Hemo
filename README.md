# RaktSetu

V1 is being implemented feature by feature. The current backend supports development-mode OTP authentication and creating and retrieving a request. Donor matching and dispatch are not implemented yet. The React client is a scaffold.

## Start the local demo API

Install Docker with Compose, then run from this folder:

```sh
docker compose up --build
```

Follow the [Feature 1 API testing guide](api-testing-feature-1.md) in a browser. Compose uses local demo credentials and a simulated OTP; it does not send an SMS. Keep it local and use fictitious data.

For development without Docker, run `npm ci`, start MongoDB and Redis locally, copy `server/.env.example` to `server/.env`, set a local JWT secret, and run `npm run dev:server`. Node.js 22 or newer is required. Run the placeholder client with `npm run dev:client`.

Run backend tests with `npm test` and build the client with `npm run build:client`. The optional MongoDB integration test requires a separately configured test database; see `server/test/mongodb.integration.test.js`. The basic API tests use mocked services.
