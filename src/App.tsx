import { useEffect, useState } from 'react';
import { bookByCode } from './lib/books';
import { Library } from './components/Library';
import { Reader } from './components/Reader';

const parseHash = () => /^#\/book\/(\w+)/.exec(location.hash)?.[1];

export function App() {
  const [code, setCode] = useState(parseHash);
  useEffect(() => {
    const on = () => setCode(parseHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const book = code ? bookByCode(code) : undefined;
  const open = (c: string) => { location.hash = `#/book/${c}`; };
  const exit = () => { location.hash = '#/'; };
  return book ? <Reader key={book.code} book={book} onExit={exit} onOpenBook={open} /> : <Library onOpen={open} />;
}
