import { describe, expect, it } from 'vitest';
import { Service, Category } from '../../types';
import { buildCategoryTabs, categoryKeyOf } from './catalogTabs';

const service = (overrides: Partial<Service>): Service =>
  ({
    id: 'srv-1',
    name: 'Layanan',
    category: 'Hair Style',
    duration_minutes: 30,
    price: 50000,
    commission_type: 'PERCENT',
    commission_value: 10,
    is_active: true,
    ...overrides,
  } as Service);

const category = (id: string, name: string): Category =>
  ({ id, name, type: 'SERVICE', is_active: true } as Category);

describe('categoryKeyOf', () => {
  it('uses category_id when present', () => {
    expect(categoryKeyOf(service({ category_id: 'cat-1' }))).toBe('id:cat-1');
  });

  it('falls back to the category name for legacy rows', () => {
    expect(categoryKeyOf(service({ category: 'Reflexology' }))).toBe('name:reflexology');
  });

  it('groups services without a category', () => {
    expect(categoryKeyOf(service({ category: '' }))).toBe('name:__none__');
  });
});

describe('buildCategoryTabs', () => {
  it('builds one tab per category used by the services, with counts', () => {
    const tabs = buildCategoryTabs(
      [
        service({ id: '1', category_id: 'cat-a', category: 'Hair Style' }),
        service({ id: '2', category_id: 'cat-a', category: 'Hair Style' }),
        service({ id: '3', category_id: 'cat-b', category: 'Reflexology' }),
      ],
      [category('cat-a', 'Hair Style'), category('cat-b', 'Reflexology')]
    );

    expect(tabs).toEqual([
      { key: 'id:cat-a', label: 'Hair Style', count: 2 },
      { key: 'id:cat-b', label: 'Reflexology', count: 1 },
    ]);
  });

  it('follows the order of the Kategori menu, not the service order', () => {
    const tabs = buildCategoryTabs(
      [
        service({ id: '1', category_id: 'cat-b', category: 'Reflexology' }),
        service({ id: '2', category_id: 'cat-a', category: 'Hair Style' }),
      ],
      [category('cat-a', 'Hair Style'), category('cat-b', 'Reflexology')]
    );

    expect(tabs.map((tab) => tab.label)).toEqual(['Hair Style', 'Reflexology']);
  });

  it('uses the name from the Kategori menu, so a rename is reflected', () => {
    const tabs = buildCategoryTabs([service({ category_id: 'cat-a', category: 'Hair Style' })], [
      category('cat-a', 'Hair Styling'),
    ]);

    expect(tabs[0].label).toBe('Hair Styling');
  });

  it('omits categories that have no services', () => {
    const tabs = buildCategoryTabs([service({ category_id: 'cat-a' })], [
      category('cat-a', 'Hair Style'),
      category('cat-empty', 'Nail Care'),
    ]);

    expect(tabs.map((tab) => tab.label)).toEqual(['Hair Style']);
  });

  it('keeps legacy services grouped by name when the menu has no match', () => {
    const tabs = buildCategoryTabs([service({ category: 'Waxing' })], []);

    expect(tabs).toEqual([{ key: 'name:waxing', label: 'Waxing', count: 1 }]);
  });

  it('labels services with no category at all', () => {
    const tabs = buildCategoryTabs([service({ category: '' })]);

    expect(tabs[0].label).toBe('Tanpa Kategori');
  });

  it('returns no tabs when there are no services', () => {
    expect(buildCategoryTabs([], [category('cat-a', 'Hair Style')])).toEqual([]);
  });

  it('skips categories that were unchecked in the Layanan menu', () => {
    const tabs = buildCategoryTabs(
      [
        service({ id: '1', category_id: 'cat-a', category: 'Hair Style' }),
        service({ id: '2', category_id: 'cat-b', category: 'Reflexology' }),
      ],
      [
        { ...category('cat-a', 'Hair Style'), show_in_pos: true },
        { ...category('cat-b', 'Reflexology'), show_in_pos: false },
      ]
    );

    expect(tabs.map((tab) => tab.label)).toEqual(['Hair Style']);
  });

  it('keeps legacy name-matched services hidden when their category is unchecked', () => {
    const tabs = buildCategoryTabs(
      [service({ category: 'Reflexology' })],
      [{ ...category('cat-b', 'Reflexology'), show_in_pos: false }]
    );

    expect(tabs).toEqual([]);
  });

  it('follows the saved drag & drop order (pos_tab_order) over the menu order', () => {
    const tabs = buildCategoryTabs(
      [
        service({ id: '1', category_id: 'cat-a', category: 'Hair Style' }),
        service({ id: '2', category_id: 'cat-b', category: 'Reflexology' }),
        service({ id: '3', category_id: 'cat-c', category: 'Waxing' }),
      ],
      [
        { ...category('cat-a', 'Hair Style'), pos_tab_order: 3 },
        { ...category('cat-b', 'Reflexology'), pos_tab_order: 1 },
        { ...category('cat-c', 'Waxing'), pos_tab_order: 2 },
      ]
    );

    expect(tabs.map((tab) => tab.label)).toEqual(['Reflexology', 'Waxing', 'Hair Style']);
  });

  it('places categories without a saved order after the ordered ones', () => {
    const tabs = buildCategoryTabs(
      [
        service({ id: '1', category_id: 'cat-a', category: 'Hair Style' }),
        service({ id: '2', category_id: 'cat-b', category: 'Reflexology' }),
      ],
      [
        { ...category('cat-a', 'Hair Style'), pos_tab_order: 0 },
        { ...category('cat-b', 'Reflexology'), pos_tab_order: 1 },
      ]
    );

    expect(tabs.map((tab) => tab.label)).toEqual(['Reflexology', 'Hair Style']);
  });

  it('shows a category by default when show_in_pos was never set', () => {
    const tabs = buildCategoryTabs(
      [service({ category_id: 'cat-a', category: 'Hair Style' })],
      [category('cat-a', 'Hair Style')]
    );

    expect(tabs.map((tab) => tab.label)).toEqual(['Hair Style']);
  });
});
