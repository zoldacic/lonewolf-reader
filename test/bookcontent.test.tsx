import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookContent } from '../src/components/BookContent';
import { parseGamebook } from '../src/lib/gamebook';

const book = parseGamebook(`<html><body>
<div class="frontmatter"><h2><a id="map">The Icy Wastes of Kalte</a></h2></div>
<div class="numbered"><h2><a id="numbered">Numbered Sections</a></h2><h3><a id="sect1">1</a></h3><p>Go.</p></div>
</body></html>`);
const render = (id: string) => renderToStaticMarkup(<BookContent section={book.sections.get(id)!} ctx={{ bookCode: '03tcok', onNavigate: () => {}, visited: new Set() }} />);

describe('the map page', () => {
  it('shows the book’s map picture from Project Aon', () => {
    expect(render('map')).toContain('src="https://www.projectaon.org/en/xhtml/lw/03tcok/map.png"');
    expect(render('sect1')).not.toContain('map.png');
  });
});
