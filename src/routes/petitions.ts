import { Router } from "express";
import { supabase } from "../lib/supabase.js";
import { HttpError } from "../lib/httpError.js";
import {
  parseId,
  parseListQuery,
  validateCreatePetition,
  validateUpdatePetition,
} from "../validation/petitions.js";

// Mounted at /petitions in index.ts, so "/" here means "/petitions".
// Express 5 forwards errors thrown in these async handlers to errorHandler.
const router = Router();

// GET /petitions  -> 200 + array (filterable and sortable)
router.get("/", async (req, res) => {
  const q = parseListQuery(req.query);

  let query = supabase
    .from("petitions")
    .select("*")
    .order(q.sort, { ascending: q.ascending })
    .limit(q.limit);

  if (q.status) query = query.eq("status", q.status);
  if (q.category) query = query.eq("category", q.category);

  const { data, error } = await query;
  if (error) throw error; // -> 500 via errorHandler

  res.status(200).json(data);
});

// GET /petitions/:id  -> 200 + petition, or 404
router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);

  const { data, error } = await supabase.from("petitions").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Petition ${id} not found`);

  res.status(200).json(data);
});

// POST /petitions  -> 201 + created petition, or 400
router.post("/", async (req, res) => {
  const petition = validateCreatePetition(req.body);

  const { data, error } = await supabase.from("petitions").insert(petition).select().single();
  if (error) throw error;

  res.status(201).json(data);
});

// PATCH /petitions/:id  -> 200 + updated petition, 400, or 404
router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const changes = validateUpdatePetition(req.body);

  const { data, error } = await supabase
    .from("petitions")
    .update(changes)
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Petition ${id} not found`);

  res.status(200).json(data);
});

// DELETE /petitions/:id  -> 204 (no body), or 404
router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);

  const { data, error } = await supabase
    .from("petitions")
    .delete()
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, `Petition ${id} not found`);

  res.status(204).end();
});

export default router;
