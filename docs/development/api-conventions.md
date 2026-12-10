# Backend API and module conventions

Use these conventions so every feature module follows the same structure and API contract.

## Module structure

- Keep feature code under `backend/src/modules/<feature>/`.
- A feature module owns its controllers, services, DTOs, schemas, and feature-specific authorization rules.
- Keep shared filters, guards, decorators, and reusable infrastructure under `backend/src/common/` or the owning shared module. Check the effect on every module before changing shared files.
- Do not access another module's Mongoose model directly. Expose a service or contract from the owning module and inject that instead.
- Avoid circular module dependencies. For cross-feature workflows, define a small service interface before implementation.

## HTTP API

- The existing global prefix is `/api`; controllers should declare resource paths beneath it (for example, `@Controller('flights')`).
- Use plural resource names and standard HTTP methods/status codes. Keep provider-management routes scoped to the authenticated provider where practical.
- Document every endpoint, request DTO, response, and error in Swagger.
- Use DTO classes with `class-validator` and `class-transformer`. The global validation pipe already rejects unknown fields and transforms inputs.
- Use the existing exception filter's JSON shape: `statusCode`, `timestamp`, `path`, and `message`. Do not return stack traces or secrets to clients.
- Lists use page-based pagination with a page size of 10 to meet `GEN-05`. Keep the response shape consistent and document it.

## Data and business rules

- Store timestamps in UTC and convert to local time only at the API/UI boundary when the requirement calls for a local zone.
- Serialize MongoDB ObjectIds as strings in JSON responses.
- Validate all business rules and ownership/role checks on the backend, even when the frontend also validates.
- Use the booking status names and transitions defined in `GEN-11`, and do not add other states.
- Use the single platform currency for booking prices. Itinerary budget conversion is a separate feature.
- Add indexes and uniqueness constraints with the owning schema when the acceptance criteria require uniqueness or frequent lookup.

## Environment and secrets

- Use the root `.env.example` as the variable-name reference and each developer's ignored root `.env` for local values.
- Add new variable names to `.env.example` with empty or safe placeholder values; never add credentials.
- Do not commit `.env`, database passwords, JWT secrets, Stripe keys, or real user data.

## Definition of ready for integration

- The module is imported by `AppModule` and follows this document's boundaries.
- Its endpoints and DTOs are documented in Swagger.
- Backend validation, authorization, and required status/error behavior are implemented.
- Required checklist IDs are linked in the change description, and dependencies are identified.
