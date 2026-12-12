import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, History, PackagePlus, Plus } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { inventoryService } from '../../services/part2Service';
import { medicationService } from '../../services/medicationService';
import type { InventoryItem, Medication, RefillRecord } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add / update inventory form
  const [medicationId, setMedicationId] = useState('');
  const [quantityRemaining, setQuantityRemaining] = useState('30');
  const [unit, setUnit] = useState('tablets');
  const [dailyConsumption, setDailyConsumption] = useState('1');
  const [reorderThreshold, setReorderThreshold] = useState('7');
  const [saving, setSaving] = useState(false);

  // Inline refill state
  const [refillTargetId, setRefillTargetId] = useState<number | null>(null);
  const [refillQty, setRefillQty] = useState('30');
  const [refillDate, setRefillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [refillNotes, setRefillNotes] = useState('');

  // History view
  const [historyByInventory, setHistoryByInventory] = useState<Record<number, RefillRecord[]>>({});
  const [expandedHistoryId, setExpandedHistoryId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [invList, medList] = await Promise.all([inventoryService.list(), medicationService.list(false)]);
      setItems(invList);
      setMedications(medList);
      if (medList.length > 0 && !medicationId) {
        setMedicationId(String(medList[0].medicationId));
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to load inventory'));
    } finally {
      setLoading(false);
    }
  }, [medicationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveInventory(e: React.FormEvent) {
    e.preventDefault();
    if (!medicationId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await inventoryService.upsert({
        medicationId: Number(medicationId),
        quantityRemaining: Number(quantityRemaining),
        unit: unit.trim() || 'tablets',
        dailyConsumption: Number(dailyConsumption),
        reorderThreshold: Number(reorderThreshold),
      });
      setSuccess('Inventory baseline saved.');
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitRefill(e: React.FormEvent, invId: number) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await inventoryService.recordRefill(invId, {
        quantityAdded: Number(refillQty),
        refillDate,
        notes: refillNotes.trim() || undefined,
      });
      setRefillTargetId(null);
      setRefillNotes('');
      setSuccess('Refill recorded and supply updated.');
      await loadData();
      if (expandedHistoryId === invId) {
        const hist = await inventoryService.history(invId);
        setHistoryByInventory((prev) => ({ ...prev, [invId]: hist }));
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleHistory(invId: number) {
    if (expandedHistoryId === invId) {
      setExpandedHistoryId(null);
      return;
    }
    setExpandedHistoryId(invId);
    try {
      const hist = await inventoryService.history(invId);
      setHistoryByInventory((prev) => ({ ...prev, [invId]: hist }));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Medication Inventory & Refills" breadcrumb="Patient / Inventory">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {/* Set / Update Inventory Form */}
      <form onSubmit={handleSaveInventory} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-blue-700" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Track or Update Medication Stock
          </h2>
        </div>

        {medications.length === 0 ? (
          <p className="text-sm text-slate-500">Add an active medication first to track its stock and refill threshold.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6 items-end">
            <div className="lg:col-span-2">
              <label htmlFor="inv-med" className="block text-xs font-medium text-slate-600 mb-1">
                Medication
              </label>
              <select
                id="inv-med"
                value={medicationId}
                onChange={(e) => setMedicationId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              >
                {medications.map((m) => (
                  <option key={m.medicationId} value={m.medicationId}>
                    {m.medicationName} {m.strength}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="inv-qty" className="block text-xs font-medium text-slate-600 mb-1">
                Qty Remaining
              </label>
              <input
                id="inv-qty"
                type="number"
                min="0"
                step="0.5"
                value={quantityRemaining}
                onChange={(e) => setQuantityRemaining(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="inv-unit" className="block text-xs font-medium text-slate-600 mb-1">
                Unit
              </label>
              <input
                id="inv-unit"
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="inv-daily" className="block text-xs font-medium text-slate-600 mb-1">
                Daily Use
              </label>
              <input
                id="inv-daily"
                type="number"
                min="0.25"
                step="0.25"
                value={dailyConsumption}
                onChange={(e) => setDailyConsumption(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="inv-threshold" className="block text-xs font-medium text-slate-600 mb-1">
                Alert Days
              </label>
              <div className="flex gap-2">
                <input
                  id="inv-threshold"
                  type="number"
                  min="1"
                  max="60"
                  value={reorderThreshold}
                  onChange={(e) => setReorderThreshold(e.target.value)}
                  required
                  className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Inventory List */}
      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No medication inventory tracked yet. Inventory automatically deducts when scheduled doses are confirmed taken.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {item.medicationName} {item.strength}
                    </h3>
                    {item.lowStock && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Refill Needed</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {item.dosageForm} · Daily usage: <span className="font-mono tabular-nums">{item.dailyConsumption}</span> {item.unit}/day · Refill alert at ≤ <span className="font-mono tabular-nums">{item.reorderThreshold}</span> days
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Remaining</p>
                    <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {item.quantityRemaining} {item.unit}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Est. Supply</p>
                    <p className={`font-mono text-lg font-semibold tabular-nums ${item.lowStock ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {item.estimatedDaysRemaining !== null ? `${item.estimatedDaysRemaining} days` : '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRefillTargetId(refillTargetId === item.id ? null : item.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
                    >
                      <PackagePlus className="h-3.5 w-3.5" />
                      <span>Record Refill</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleHistory(item.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>History</span>
                    </button>
                  </div>
                </div>
              </div>

              {refillTargetId === item.id && (
                <form
                  onSubmit={(e) => void handleSubmitRefill(e, item.id)}
                  className="border-t border-slate-200 pt-4 grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Quantity Added ({item.unit})
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.5"
                      value={refillQty}
                      onChange={(e) => setRefillQty(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Refill Date</label>
                    <input
                      type="date"
                      value={refillDate}
                      onChange={(e) => setRefillDate(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Notes (optional)</label>
                    <input
                      type="text"
                      value={refillNotes}
                      onChange={(e) => setRefillNotes(e.target.value)}
                      placeholder="Pharmacy pickup"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      Confirm Refill
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefillTargetId(null)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {expandedHistoryId === item.id && (
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Refill History</p>
                  {(historyByInventory[item.id] ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500">No refill transactions recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {(historyByInventory[item.id] ?? []).map((r) => (
                        <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono tabular-nums text-slate-700">
                            {r.refillDate} · +{r.quantityAdded} {item.unit} ({r.previousQuantity} → {r.newQuantity})
                          </span>
                          <span className="text-slate-500">{r.notes || 'Standard refill'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
