import { HttpError } from "../lib/httpError.js";
import { Constants, type Enums, type TablesInsert, type TablesUpdate } from "../types/database.types.js";

// Allowed enum values come straight from the generated types,
// so validation can never drift from the database schema.
const CATEGORIES = Constants.public.Enums.petition_category;
const STATUSES = Constants.public.Enums.petition_status;

const LIMITS = { citizen_name: 100, title: 150, description: 2000, doom_response: 2000 } as const;

type Body = Record<string, unknown>;

function assertObject(body: unknown): Body {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object");
  }
  return body as Body;
}

function rejectUnknownFields(body: Body, allowed: readonly string[], errors: string[]) {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) errors.push(`Unknown field "${key}"`);
  }
}

// Returns the trimmed string, or undefined after recording an error.
function checkText(body: Body, field: keyof typeof LIMITS, errors: string[]): string | undefined {
  const value = body[field];
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`"${field}" must be a non-empty string`);
    return undefined;
  }
  if (value.trim().length > LIMITS[field]) {
    errors.push(`"${field}" must be at most ${LIMITS[field]} characters`);
    return undefined;
  }
  return value.trim();
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

// POST /petitions: a citizen files a new petition.
// status and doom_response are NOT accepted here; only Doom decides those (via PATCH).
export function validateCreatePetition(raw: unknown): TablesInsert<"petitions"> {
  const body = assertObject(raw);
  const errors: string[] = [];
  rejectUnknownFields(body, ["citizen_name", "title", "description", "category"], errors);

  const citizen_name = checkText(body, "citizen_name", errors);
  const title = checkText(body, "title", errors);
  const description = checkText(body, "description", errors);

  let category: Enums<"petition_category"> | undefined;
  if (body.category !== undefined) {
    if (isOneOf(CATEGORIES, body.category)) category = body.category;
    else errors.push(`"category" must be one of: ${CATEGORIES.join(", ")}`);
  }

  if (errors.length > 0 || !citizen_name || !title || !description) {
    throw new HttpError(400, "Invalid petition", errors);
  }
  return { citizen_name, title, description, ...(category && { category }) };
}

// PATCH /petitions/:id: partial update. Any subset of fields, but at least one.
export function validateUpdatePetition(raw: unknown): TablesUpdate<"petitions"> {
  const body = assertObject(raw);
  const errors: string[] = [];
  const allowed = ["citizen_name", "title", "description", "category", "status", "doom_response"];
  rejectUnknownFields(body, allowed, errors);

  const update: TablesUpdate<"petitions"> = {};

  for (const field of ["citizen_name", "title", "description"] as const) {
    if (body[field] !== undefined) {
      const value = checkText(body, field, errors);
      if (value) update[field] = value;
    }
  }

  if (body.category !== undefined) {
    if (isOneOf(CATEGORIES, body.category)) update.category = body.category;
    else errors.push(`"category" must be one of: ${CATEGORIES.join(", ")}`);
  }

  if (body.status !== undefined) {
    if (isOneOf(STATUSES, body.status)) update.status = body.status;
    else errors.push(`"status" must be one of: ${STATUSES.join(", ")}`);
  }

  if (body.doom_response !== undefined) {
    if (body.doom_response === null) update.doom_response = null;
    else {
      const value = checkText(body, "doom_response", errors);
      if (value) update.doom_response = value;
    }
  }

  if (errors.length === 0 && Object.keys(update).length === 0) {
    errors.push(`Provide at least one of: ${allowed.join(", ")}`);
  }
  if (errors.length > 0) throw new HttpError(400, "Invalid update", errors);
  return update;
}

// :id must be a positive whole number. Otherwise 400, not a database error.
export function parseId(param: string): number {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, `Petition id must be a positive integer, got "${param}"`);
  }
  return id;
}

const SORT_FIELDS = ["created_at", "title", "status", "category"] as const;
export type SortField = (typeof SORT_FIELDS)[number];

export interface ListQuery {
  status?: Enums<"petition_status">;
  category?: Enums<"petition_category">;
  sort: SortField;
  ascending: boolean;
  limit: number;
}

// GET /petitions?status=&category=&sort=&order=&limit=
export function parseListQuery(query: Record<string, unknown>): ListQuery {
  const errors: string[] = [];
  const result: ListQuery = { sort: "created_at", ascending: false, limit: 50 };

  if (query.status !== undefined) {
    if (isOneOf(STATUSES, query.status)) result.status = query.status;
    else errors.push(`"status" must be one of: ${STATUSES.join(", ")}`);
  }
  if (query.category !== undefined) {
    if (isOneOf(CATEGORIES, query.category)) result.category = query.category;
    else errors.push(`"category" must be one of: ${CATEGORIES.join(", ")}`);
  }
  if (query.sort !== undefined) {
    if (isOneOf(SORT_FIELDS, query.sort)) result.sort = query.sort;
    else errors.push(`"sort" must be one of: ${SORT_FIELDS.join(", ")}`);
  }
  if (query.order !== undefined) {
    if (query.order === "asc" || query.order === "desc") result.ascending = query.order === "asc";
    else errors.push(`"order" must be "asc" or "desc"`);
  }
  if (query.limit !== undefined) {
    const limit = Number(query.limit);
    if (Number.isInteger(limit) && limit >= 1 && limit <= 100) result.limit = limit;
    else errors.push(`"limit" must be an integer from 1 to 100`);
  }

  if (errors.length > 0) throw new HttpError(400, "Invalid query parameters", errors);
  return result;
}
