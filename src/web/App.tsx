import { useCallback, useState } from 'react';
import type { Entry, EntryInput, Receipt } from '../shared/model';
import { api } from './api';
import { blankDraft, copyOf, draftFrom, type Draft } from './draft';
import { EntryForm } from './EntryForm';
import { EntryList } from './EntryList';
import { saveLastLabels } from './lastUsed';
import { ListsPage } from './ListsPage';
import { queueEntry } from './outbox';
import { Notice } from './Notice';
import type { PendingReceipt } from './outboxStore';
import { PendingList } from './PendingList';
import { ReportPage } from './ReportPage';
import { forgetShared } from './sharedReceipts';
import { useAppUpdate } from './useAppUpdate';
import { useFeatures } from './useFeatures';
import { useInstallPrompt } from './useInstallPrompt';
import { useLists } from './useLists';
import { useOutbox } from './useOutbox';

type Tab = 'add' | 'entries' | 'report' | 'lists';
type Editing = { id: string; draft: Draft; receipts: Receipt[]; isNew: boolean };

const TAB_NAMES: Record<Tab, string> = { add: 'Add', entries: 'Entries', report: 'Report', lists: 'Lists' };

function newEntry(draft = blankDraft()): Editing {
  return { id: crypto.randomUUID(), draft, receipts: [], isNew: true };
}

function firstTab(): Tab {
  const wanted = new URLSearchParams(window.location.search).get('tab') ?? '';
  return wanted in TAB_NAMES ? (wanted as Tab) : 'add';
}

function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav>
      {(Object.keys(TAB_NAMES) as Tab[]).map((name) => (
        <button key={name} aria-current={name === tab ? 'page' : undefined} onClick={() => onChange(name)}>
          {TAB_NAMES[name]}
        </button>
      ))}
      <button
        type="button"
        onClick={() => {
          void api.signOut().then(() => window.location.reload());
        }}
      >
        Sign out
      </button>
    </nav>
  );
}

export function App() {
  const [tab, setTab] = useState(firstTab);
  const [editing, setEditing] = useState(newEntry);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const markChanged = useCallback(() => setVersion((current) => current + 1), []);
  const applyUpdate = useAppUpdate();
  const install = useInstallPrompt();
  const { readReceipts } = useFeatures();
  const { lists, needsSignIn: isSignedOut, reload } = useLists();
  const { pending, needsSignIn, upload, refresh } = useOutbox(markChanged);

  const open = (next: Editing) => {
    setEditing(next);
    setMessage('');
    setTab('add');
  };

  const save = async (input: EntryInput, receipts: PendingReceipt[]) => {
    const { id } = editing;
    await queueEntry(id, input, receipts);
    await forgetShared(receipts.map((receipt) => receipt.id));
    saveLastLabels(input.labels);
    setEditing(newEntry());
    setMessage('Saved');
    const report = await upload();
    if (report.duplicateIds.includes(id)) setMessage('Saved, but you already have one with this date and amount');
  };

  const change = async (action: () => Promise<unknown>) => {
    try {
      await action();
      markChanged();
    } catch {
      setMessage('That did not work. Check your connection.');
    }
  };

  const remove = (entry: Entry) => {
    if (window.confirm('Move this entry to trash?')) void change(() => api.deleteEntry(entry.id));
  };

  const changeTab = (next: Tab) => {
    setMessage('');
    setTab(next);
    reload().catch(() => undefined);
  };

  return (
    <>
      <TabBar tab={tab} onChange={changeTab} />
      <main>
        {applyUpdate && (
          <Notice
            title="A new version is ready"
            text="Save your entry first. The app will reload."
            action="Update"
            onAction={applyUpdate}
          />
        )}
        {install && !applyUpdate && (
          <Notice
            title="Install Ledger"
            text="Open it from your home screen or desktop, like any other app."
            action="Install"
            onAction={install}
          />
        )}
        {(isSignedOut || needsSignIn) && (
          <p className="problem">
            <a href="/api/sign-in">Sign in with Google</a> to see and upload your entries.
          </p>
        )}
        <PendingList items={pending} onRetry={() => void upload()} onChanged={() => void refresh()} />
        {message && (
          <p className="message" role="status">
            {message}
          </p>
        )}
        <div hidden={tab !== 'add'}>
          <EntryForm
            key={editing.id}
            initial={editing.draft}
            takesShared={editing.isNew}
            savedReceipts={editing.receipts}
            lists={lists}
            canReadReceipts={readReceipts}
            onSave={save}
            onListsChanged={reload}
          />
        </div>
        {tab === 'entries' && (
          <EntryList
            lists={lists}
            version={version}
            onEdit={(entry) => open({ id: entry.id, draft: draftFrom(entry), receipts: entry.receipts, isNew: false })}
            onCopy={(entry) => open(newEntry(copyOf(entry)))}
            onDelete={remove}
            onRestore={(entry) => void change(() => api.restoreEntry(entry.id))}
          />
        )}
        {tab === 'report' && <ReportPage lists={lists} version={version} />}
        {tab === 'lists' && <ListsPage lists={lists} onChanged={reload} />}
      </main>
    </>
  );
}
