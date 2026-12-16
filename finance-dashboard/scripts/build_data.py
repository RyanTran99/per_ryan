"""Build the dashboard's CSV datasets from a MISA "Sổ thu chi" export.

Usage:
    python scripts/build_data.py <Bang_ke_thu_chi_....xlsx> <out_dir>

Rules (see README):
- Family wallets: names starting with "chielin" ("Chielinn ..." and the old "Chielin - Old").
- Every other wallet is personal; wallets in EXCLUDE_WALLETS are dropped.
- Income/expense exclude wallet transfers (no category) and debt flows.
"""
import re
import sys
from pathlib import Path

import openpyxl
import pandas as pd

FAMILY_PREFIX = 'chielin'
EXCLUDE_WALLETS = ['chi tiêu gia đình']
DEBT = ['Cho vay', 'Thu nợ', 'Đi vay', 'Trả nợ']
YEARS = [2023, 2024, 2025, 2026]
YTD_CUTOFF = (12, 16)  # month, day: compare every year over 1/1–16/12
SNAPSHOT = pd.Timestamp('2026-12-16')
NAMES = {
    'chielinn': 'Chielinn', 'chielinn - savings': 'Chielinn - Savings', 'chielinn - credit card': 'Chielinn - Credit Card',
    'chielinn - gold': 'Chielinn - Gold', 'chielinn - travel': 'Chielinn - Travel', 'chielinn - saving book 1': 'Chielinn - Saving Book 1',
    'chielinn - saving book 2': 'Chielinn - Saving Book 2', 'chielinn - saving book 3': 'Chielinn - Saving Book 3',
    'chielinn - saving book 4': 'Chielinn - Saving Book 4', 'chielin - old': 'Chielin - Old', 'daily': 'Daily', 'savings': 'Savings',
    'invests': 'Invests', 'credit tp': 'Credit TP', 'temporary': 'Temporary', 'chi tiêu gia đình': 'Chi tiêu gia đình',
    'aus': 'Aus', 'other': 'Other',
}


def load(xlsx):
    """One row per transaction; each worksheet of the export is one wallet."""
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    rows = []
    for ws in wb.worksheets:
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if i >= 11 and isinstance(r[0], int):
                rows.append((ws.title,) + r[:11])
    df = pd.DataFrame(rows, columns=['wallet', 'stt', 'date', 'time', 'inc', 'exp', 'bal', 'cat', 'sub', 'who', 'event', 'desc'])
    df['dt'] = pd.to_datetime(df.date + ' ' + df.time, format='%d/%m/%Y %H:%M')
    return df


def scope_of(wallet):
    return 'Gia đình' if wallet.startswith(FAMILY_PREFIX) else 'Cá nhân'


def wallet_type(w):
    if 'saving book' in w: return 'Sổ tiết kiệm'
    if 'gold' in w: return 'Vàng'
    if 'invest' in w: return 'Đầu tư'
    if 'credit' in w: return 'Thẻ tín dụng'
    if 'saving' in w: return 'Quỹ tiết kiệm'
    return 'Tiền chi tiêu'


def income_source(r):
    if r['cat'] == 'Lương' and 'thai sản' in r['desc'].lower(): return 'Trợ cấp thai sản'
    if r['cat'] == 'Lương' and r['desc'].startswith('HEN'): return 'Lương (HEN)'
    if r['cat'] == 'Tiền vào': return 'Tiền vào khác'
    return {'Adjust +': 'Điều chỉnh số dư', 'Lãi tiết kiệm': 'Lãi tiết kiệm & đầu tư', 'Tiền lãi': 'Lãi tiết kiệm & đầu tư'}.get(r['cat'], r['cat'])


def counterparty(desc):
    m = re.match(r'\s*Cho\s+(.*?)\s+vay', desc) or re.match(r'\s*(.*?)\s+trả nợ', desc)
    if m: return m.group(1).strip()
    if 'chợ' in desc.lower(): return 'Trừ tiền chợ'
    return desc.split('(')[0].strip()[:30] or '(không ghi)'


def balances_at(df, cut):
    """Sum of each wallet's last balance on or before `cut`, by scope."""
    out = {'Gia đình': 0, 'Cá nhân': 0}
    for w, g in df.groupby('wallet'):
        g = g[g.dt <= cut].sort_values(['dt', 'stt'], ascending=[False, True])
        if len(g): out[scope_of(w)] += int(g.iloc[0].bal)
    return out


def main(xlsx, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    df = load(xlsx)
    df = df[~df.wallet.isin(EXCLUDE_WALLETS)].copy()
    df['desc'] = df.desc.fillna('')
    df['scope'] = df.wallet.map(scope_of)
    df['y'] = df.dt.dt.year
    df['m'] = df.dt.dt.strftime('%Y-%m')

    op = df[df.cat.notna() & ~df.cat.isin(DEBT)].copy()
    op['cat2'] = op.cat.replace({'Adjust': 'Chênh lệch chưa ghi (Adjust)', 'NY': 'Người yêu / vợ (NY)', 'Other': 'Khác'})
    inc = op[op.inc > 0].copy(); inc['src'] = inc.apply(income_source, axis=1)
    exp = op[op.exp > 0]

    # monthly income / expense by scope
    rows = []
    for s in ['Gia đình', 'Cá nhân']:
        for m in pd.period_range('2022-12', SNAPSHOT.strftime('%Y-%m'), freq='M').strftime('%Y-%m'):
            i = inc[(inc.scope == s) & (inc.m == m)].inc.sum(); e = exp[(exp.scope == s) & (exp.m == m)].exp.sum()
            rows.append(dict(month=m, scope=s, income=int(i), expense=int(e), net=int(i - e)))
    pd.DataFrame(rows).to_csv(out / 'monthly.csv', index=False)

    # same period (1/1 – cutoff) every year
    rows = []
    for y in YEARS:
        cut = pd.Timestamp(year=y, month=YTD_CUTOFF[0], day=YTD_CUTOFF[1], hour=23, minute=59)
        for s in ['Gia đình', 'Cá nhân', 'Tổng']:
            f = lambda d: d[(d.y == y) & (d.dt <= cut) & ((d.scope == s) if s != 'Tổng' else True)]
            i = f(inc).inc.sum(); e = f(exp).exp.sum()
            rows.append(dict(period=str(y), scope=s, income=int(i), expense=int(e), net=int(i - e), rate=round((i - e) / i, 4) if i else 0))
    pd.DataFrame(rows).to_csv(out / 'ytd.csv', index=False)

    # categories, subcategories, income sources by year
    c = exp[exp.y >= YEARS[0]].groupby(['y', 'scope', 'cat2']).exp.sum().reset_index()
    c.columns = ['year', 'scope', 'category', 'expense']; c.to_csv(out / 'categories.csv', index=False)
    sub = exp[exp.y >= YEARS[0]].copy(); sub['sub'] = sub['sub'].fillna('(chung)')
    sub = sub.groupby(['y', 'scope', 'cat2', 'sub']).agg(expense=('exp', 'sum'), count=('stt', 'size')).reset_index()
    sub.columns = ['year', 'scope', 'category', 'subcategory', 'expense', 'count']
    sub.sort_values(['year', 'expense'], ascending=[True, False]).to_csv(out / 'sub.csv', index=False)
    ic = inc[inc.y >= YEARS[0]].groupby(['y', 'scope', 'src']).inc.sum().reset_index()
    ic.columns = ['year', 'scope', 'source', 'income']; ic.to_csv(out / 'income.csv', index=False)

    # current balance per wallet
    last = df.sort_values('dt').groupby('wallet').tail(1).set_index('wallet')
    b = [dict(wallet=NAMES.get(w, w), scope=scope_of(w), type=wallet_type(w),
              balance=int(df[df.wallet == w].sort_values(['dt', 'stt'], ascending=[False, True]).iloc[0].bal),
              last_activity=last.loc[w, 'dt'].strftime('%Y-%m-%d'), transactions=int((df.wallet == w).sum()))
         for w in df.wallet.unique()]
    pd.DataFrame(b).sort_values('balance', ascending=False).to_csv(out / 'balances.csv', index=False)

    # loans by counterparty and by year
    L = df[df.cat.isin(['Cho vay', 'Thu nợ'])].copy(); L['cp'] = L.desc.map(counterparty)
    g = L.groupby('cp').agg(lent=('exp', 'sum'), repaid=('inc', 'sum'), count=('stt', 'size'), last=('dt', 'max')).reset_index()
    g['outstanding'] = g.lent - g.repaid; g['last'] = g['last'].dt.strftime('%Y-%m-%d')
    g.rename(columns={'cp': 'counterparty', 'last': 'last_activity'}).sort_values('lent', ascending=False).to_csv(out / 'loans.csv', index=False)
    L.groupby(['y', 'scope']).agg(lent=('exp', 'sum'), repaid=('inc', 'sum')).reset_index().rename(columns={'y': 'year'}).to_csv(out / 'loans_year.csv', index=False)

    # 20 largest expenses per year and view
    tops = []
    for y in YEARS:
        for v in ['Tất cả', 'Gia đình', 'Cá nhân']:
            t = exp[(exp.y == y) & ((exp.scope == v) if v != 'Tất cả' else True)].sort_values('exp', ascending=False).head(20)
            tops.append(pd.DataFrame({'year': y, 'view': v, 'rank': range(1, len(t) + 1), 'date': t.dt.dt.strftime('%Y-%m-%d').values,
                                      'wallet': t.wallet.map(lambda w: NAMES.get(w, w)).values, 'scope': t.scope.values, 'category': t.cat2.values,
                                      'subcategory': t['sub'].fillna('').values, 'amount': t.exp.values, 'note': t.desc.str.replace('\n', ' ').values}))
    pd.concat(tops).to_csv(out / 'top.csv', index=False)

    # total balance at each month end (last point = snapshot date)
    ends = [pd.Timestamp('2022-12-31')] + list(pd.date_range('2023-01-31', SNAPSHOT - pd.offsets.MonthEnd(1), freq='ME')) + [SNAPSHOT]
    rows = []
    for e in ends:
        for s, v in balances_at(df, e + pd.Timedelta(hours=23, minutes=59)).items():
            rows.append(dict(date=e.strftime('%Y-%m-%d'), scope=s, balance=v))
    pd.DataFrame(rows).to_csv(out / 'networth.csv', index=False)
    print('wrote', len(list(out.glob('*.csv'))), 'files to', out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
