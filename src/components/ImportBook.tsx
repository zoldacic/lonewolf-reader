import { useState } from 'react';
import type { BookInfo } from '../lib/books';
import { unwrapSavedPage } from '../lib/savedpage';
import { bookFromHtml } from '../lib/books';
import { aonBookPage, storeBook } from '../lib/aon';

interface Props {
  book: BookInfo;
  onImported: () => void;
  onExit: () => void;
}

/** Shown when a book isn't stored yet and can't be downloaded automatically. */
export function ImportBook({ book, onImported, onExit }: Props) {
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setMsg(undefined);
    try {
      const html = unwrapSavedPage(await file.text());
      const found = bookFromHtml(html);
      if (found && found.code !== book.code) {
        throw new Error(`That file is ${found.number}. ${found.title}, not ${book.title}.`);
      }
      await storeBook(book.code, html);
      onImported();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="import-page">
      <div className="panel import-box">
        <h2>{book.number}. {book.title}</h2>
        <ol>
          <li>
            <b>Long-press</b> this link and choose <i>Download link</i> (Android) or <i>Download Linked File</i> (iPhone):
            <br /><a href={aonBookPage(book.code)} download={`${book.code}.htm`}>{book.code}.htm on projectaon.org</a>
          </li>
          <li>
            Pick the downloaded file:
            <br />
            <label className="file-button">
              Choose book file…
              <input type="file" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          </li>
        </ol>
        <p className="hint">The book is then stored on this device and works offline.</p>
        {msg && <p className="warn">{msg}</p>}
        <div className="modal-actions">
          <button type="button" onClick={onExit}>Back to library</button>
        </div>
      </div>
    </div>
  );
}
