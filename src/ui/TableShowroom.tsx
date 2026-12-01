import React, { useState } from 'react';
import { ArrowLeft, Check, Coins, Lock } from 'lucide-react';
import {
  DECOR_OPTIONS,
  FELT_OPTIONS,
  getDefaultTableCustomization,
  getTableDef,
  LIGHTING_OPTIONS,
  POCKET_OPTIONS,
  RAIL_OPTIONS,
  TABLES_CATALOG,
} from '../catalog/TablesCatalog';
import type { SaveData, TableCustomization, TableId } from '../core/types';

type CustomTab = 'tables' | 'felt' | 'rails' | 'pockets' | 'decor' | 'lighting';

interface TableShowroomProps {
  save: SaveData;
  onBack: () => void;
  onPreviewCustomization: (custom: TableCustomization) => void;
  onSelectTable: (tableId: TableId) => void;
  onUnlockTable: (tableId: TableId) => { ok: boolean; reason?: string };
  onSelectOption: (
    field: keyof Omit<TableCustomization, 'tableId'>,
    optionId: string,
    cost: number
  ) => { ok: boolean; reason?: string };
}

export const TableShowroom: React.FC<TableShowroomProps> = ({
  save,
  onBack,
  onPreviewCustomization,
  onSelectTable,
  onUnlockTable,
  onSelectOption,
}) => {
  const [tab, setTab] = useState<CustomTab>('tables');
  const [previewTableId, setPreviewTableId] = useState<TableId>(save.tableCustomization.tableId);
  const [feedback, setFeedback] = useState<string | null>(null);

  const previewTable = getTableDef(previewTableId);
  const tableUnlocked = save.unlockedTables.includes(previewTableId);
  const tableEquipped = save.tableCustomization.tableId === previewTableId;

  const notify = (msg?: string) => {
    if (!msg) return;
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2200);
  };

  const handlePickTableCard = (id: TableId) => {
    setPreviewTableId(id);
    if (save.unlockedTables.includes(id)) {
      onSelectTable(id);
    } else {
      onPreviewCustomization(getDefaultTableCustomization(id));
    }
  };

  const handleBack = () => {
    onPreviewCustomization(save.tableCustomization);
    onBack();
  };

  return (
    <div className="showroom-layout">
      <header className="showroom-header interactive">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost btn-sm" onClick={handleBack}>
            <ArrowLeft size={15} strokeWidth={1.6} />
            Menu
          </button>
          <div>
            <div className="display" style={{ fontSize: 19, fontWeight: 600, lineHeight: 1 }}>
              TABLE STUDIO
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
              Drag 360° to inspect pockets, rails &amp; lighting
            </div>
          </div>
        </div>

        <div className="telemetry-bar">
          <div className="telemetry-item" style={{ cursor: 'default' }}>
            <Coins size={14} strokeWidth={1.6} />
            <span className="mono">{save.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="showroom-middle">
        <aside className="panel inspector-card interactive">
          <div>
            <h2 className="display" style={{ margin: 0, fontSize: 22, fontWeight: 600, lineHeight: 1.05 }}>
              {previewTable.name}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              {previewTable.subtitle}
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {previewTable.description}
          </p>

          <div className="brass-rule" />

          {feedback && <div style={{ fontSize: 12, color: 'var(--negative)' }}>{feedback}</div>}

          {!tableUnlocked ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {previewTable.unlockRequirementText}
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const res = onUnlockTable(previewTable.id);
                  if (!res.ok) notify(res.reason);
                }}
              >
                <Lock size={15} strokeWidth={1.6} />
                Unlock Table · {previewTable.unlockCost.toLocaleString()}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: 'var(--positive)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Check size={14} strokeWidth={2} />
                {tableEquipped ? 'Active Table' : 'Owned'}
              </span>
              {!tableEquipped && (
                <button className="btn btn-primary btn-sm" onClick={() => onSelectTable(previewTable.id)}>
                  Equip
                </button>
              )}
            </div>
          )}
        </aside>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} className="interactive">
        <div className="tab-bar">
          {(
            [
              ['tables', 'Tables'],
              ['felt', 'Felt'],
              ['rails', 'Rails'],
              ['pockets', 'Pockets'],
              ['decor', 'Trim'],
              ['lighting', 'Lighting'],
            ] as Array<[CustomTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              className={`tab-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="carousel-strip">
          {tab === 'tables' &&
            TABLES_CATALOG.map((t) => {
              const owned = save.unlockedTables.includes(t.id);
              const active = save.tableCustomization.tableId === t.id;
              return (
                <button
                  key={t.id}
                  className={`item-pill ${previewTableId === t.id ? 'selected' : ''}`}
                  onClick={() => handlePickTableCard(t.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: t.accentHex }} />
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${t.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{t.name}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t.subtitle}</span>
                </button>
              );
            })}

          {tab === 'felt' &&
            FELT_OPTIONS.map((opt) => {
              const owned = save.unlockedOptions.includes(opt.id) || opt.unlockCost === 0;
              const active = save.tableCustomization.feltId === opt.id;
              return (
                <button
                  key={opt.id}
                  className={`item-pill ${active ? 'selected' : ''}`}
                  onClick={() => {
                    const res = onSelectOption('feltId', opt.id, opt.unlockCost);
                    if (!res.ok) notify(res.reason);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: opt.colorHex }} />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${opt.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{opt.name}</span>
                </button>
              );
            })}

          {tab === 'rails' &&
            RAIL_OPTIONS.map((opt) => {
              const owned = save.unlockedOptions.includes(opt.id) || opt.unlockCost === 0;
              const active = save.tableCustomization.railId === opt.id;
              return (
                <button
                  key={opt.id}
                  className={`item-pill ${active ? 'selected' : ''}`}
                  onClick={() => {
                    const res = onSelectOption('railId', opt.id, opt.unlockCost);
                    if (!res.ok) notify(res.reason);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: opt.colorHex }} />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${opt.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{opt.name}</span>
                </button>
              );
            })}

          {tab === 'pockets' &&
            POCKET_OPTIONS.map((opt) => {
              const owned = save.unlockedOptions.includes(opt.id) || opt.unlockCost === 0;
              const active = save.tableCustomization.pocketId === opt.id;
              return (
                <button
                  key={opt.id}
                  className={`item-pill ${active ? 'selected' : ''}`}
                  onClick={() => {
                    const res = onSelectOption('pocketId', opt.id, opt.unlockCost);
                    if (!res.ok) notify(res.reason);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: opt.colorHex }} />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${opt.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{opt.name}</span>
                </button>
              );
            })}

          {tab === 'decor' &&
            DECOR_OPTIONS.map((opt) => {
              const owned = save.unlockedOptions.includes(opt.id) || opt.unlockCost === 0;
              const active = save.tableCustomization.decorId === opt.id;
              return (
                <button
                  key={opt.id}
                  className={`item-pill ${active ? 'selected' : ''}`}
                  onClick={() => {
                    const res = onSelectOption('decorId', opt.id, opt.unlockCost);
                    if (!res.ok) notify(res.reason);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: opt.colorHex }} />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${opt.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{opt.name}</span>
                </button>
              );
            })}

          {tab === 'lighting' &&
            LIGHTING_OPTIONS.map((opt) => {
              const owned = save.unlockedOptions.includes(opt.id) || opt.unlockCost === 0;
              const active = save.tableCustomization.lightingId === opt.id;
              return (
                <button
                  key={opt.id}
                  className={`item-pill ${active ? 'selected' : ''}`}
                  onClick={() => {
                    const res = onSelectOption('lightingId', opt.id, opt.unlockCost);
                    if (!res.ok) notify(res.reason);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="item-swatch" style={{ background: opt.keyColor }} />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {active ? 'Active' : owned ? 'Owned' : `${opt.unlockCost}`}
                    </span>
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 500 }}>{opt.name}</span>
                </button>
              );
            })}
        </div>
      </div>
    </div>
  );
};
