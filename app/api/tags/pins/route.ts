import { type NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

type PinKind = "genre" | "moment";

function isKind(v: unknown): v is PinKind {
  return v === "genre" || v === "moment";
}

/** Pinned genre/moment tag ids for the current user, oldest pin first. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("pinned_tags")
    .select("kind, tag_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const genre: number[] = [];
  const moment: number[] = [];
  for (const row of data ?? []) {
    const id = Number(row.tag_id);
    if (!Number.isInteger(id)) continue;
    if (row.kind === "genre") genre.push(id);
    else if (row.kind === "moment") moment.push(id);
  }
  return NextResponse.json(
    { genre, moment },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** Body: { kind: "genre" | "moment", tag_id: number, pinned: boolean } */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { kind?: unknown; tag_id?: unknown; pinned?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const tagId = Number(body.tag_id);
  if (!isKind(body.kind) || !Number.isInteger(tagId) || tagId <= 0) {
    return NextResponse.json({ error: "Invalid tag" }, { status: 400 });
  }

  if (body.pinned === true) {
    const { error } = await supabase
      .from("pinned_tags")
      .upsert(
        { user_id: user.id, kind: body.kind, tag_id: tagId },
        { onConflict: "user_id,kind,tag_id", ignoreDuplicates: true },
      );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  } else {
    const { error } = await supabase
      .from("pinned_tags")
      .delete()
      .eq("user_id", user.id)
      .eq("kind", body.kind)
      .eq("tag_id", tagId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
