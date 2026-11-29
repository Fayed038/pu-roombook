"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { FACILITIES, FACILITY_LABEL, ROOM_TYPES, ROOM_TYPE_LABEL } from "@/lib/constants";

export type RoomFormValue = {
  id?: string;
  code: string;
  name: string;
  building: string;
  floor: number;
  type: string;
  capacity: number;
  facilities: string[];
  description: string;
  isActive: boolean;
};

export function RoomForm({ initial, buildings }: { initial?: RoomFormValue; buildings: string[] }) {
  const router = useRouter();
  const [f, setF] = useState<RoomFormValue>(
    initial ?? { code: "", name: "", building: "", floor: 1, type: "classroom", capacity: 40, facilities: [], description: "", isActive: true },
  );
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const editing = !!initial?.id;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    const { id: _id, ...body } = f;
    const r = editing ? await api(`/api/admin/rooms/${initial!.id}`, body, "PUT") : await api("/api/admin/rooms", body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      setFields(r.fields ?? {});
      return;
    }
    router.push("/admin/rooms");
    router.refresh();
  }

  const toggle = (fac: string) => setF({ ...f, facilities: f.facilities.includes(fac) ? f.facilities.filter((x) => x !== fac) : [...f.facilities, fac] });
  const err = (k: string) => (fields[k] ? <span className="err">{fields[k]}</span> : null);

  return (
    <form onSubmit={submit} className="panel p-5 grid gap-4" noValidate>
      {error && (
        <p role="alert" className="rounded-md border border-stop/40 bg-stop-soft text-stop px-3 py-2.5 text-sm font-bold">
          {error}
        </p>
      )}
      <div className="grid sm:grid-cols-[10rem_1fr] gap-4">
        <label className="field">
          <span>Room code</span>
          <input className="input uppercase" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="AB-305" maxLength={20} required />
          {err("code")}
        </label>
        <label className="field">
          <span>Display name</span>
          <input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Classroom 305" maxLength={80} required />
          {err("name")}
        </label>
      </div>
      <div className="grid sm:grid-cols-[1fr_7rem] gap-4">
        <label className="field">
          <span>Building</span>
          <input className="input" list="buildings" value={f.building} onChange={(e) => setF({ ...f, building: e.target.value })} maxLength={60} required />
          <datalist id="buildings">
            {buildings.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          {err("building")}
        </label>
        <label className="field">
          <span>Floor</span>
          <input className="input tnum" type="number" min={-2} max={50} value={f.floor} onChange={(e) => setF({ ...f, floor: Number(e.target.value) })} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label className="field">
          <span>Type</span>
          <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {ROOM_TYPES.map((t) => (
              <option key={t} value={t}>
                {ROOM_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Seats</span>
          <input className="input tnum" type="number" min={1} max={2000} value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} />
          {err("capacity")}
        </label>
      </div>
      <fieldset>
        <legend className="font-bold text-[0.9rem] mb-2">Facilities</legend>
        <div className="flex flex-wrap gap-2">
          {FACILITIES.map((fac) => (
            <label key={fac} className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1 text-sm font-bold ${f.facilities.includes(fac) ? "bg-ink text-white border-ink" : "bg-card border-line hover:border-ink"}`}>
              <input type="checkbox" className="sr-only" checked={f.facilities.includes(fac)} onChange={() => toggle(fac)} />
              {FACILITY_LABEL[fac]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span>
          Description <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea className="input min-h-20" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={500} />
      </label>
      <label className="flex items-center gap-2.5 font-bold">
        <input type="checkbox" className="size-4 accent-ink" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />
        Open for booking
        <span className="font-normal text-muted text-sm">(untick for renovation or closure; existing bookings stay)</span>
      </label>
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Add room"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => router.back()}>
          Cancel
        </button>
      </div>
    </form>
  );
}
