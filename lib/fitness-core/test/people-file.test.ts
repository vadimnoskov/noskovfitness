import { describe, expect, it } from 'vitest';
import { cleanEmail, cleanName, decodeFile, guessColumns, parsePeopleFile, sortPeople } from '../src/members/people-file';

describe('bringing in a list', () => {
  it('reads quotes, commas and line breaks inside cells', () => {
    const t = parsePeopleFile('\uFEFFFirst Name,Last Name,Email,Notes\r\nAnna,"Smith, Jr.",anna@x.com,"said ""hi""\nthen left"\r\n\r\n');
    expect(t).toEqual({ headers: ['First Name', 'Last Name', 'Email', 'Notes'], rows: [['Anna', 'Smith, Jr.', 'anna@x.com', 'said "hi"\nthen left']] });
  });
  it('reads semicolons and tabs, and a file without headings', () => {
    expect(parsePeopleFile('Name;Email\nA;a@x.com').rows).toEqual([['A', 'a@x.com']]);
    const t = parsePeopleFile('Anna\ta@x.com\nVera\tv@x.com');
    expect(t.rows.length).toBe(2); expect(guessColumns(t).email).toBe(1);
  });
  it('knows the columns of GoHighLevel and gym software', () => {
    expect(guessColumns({ headers: ['Contact Id', 'First Name', 'Last Name', 'Phone', 'Email', 'Created', 'Tags'], rows: [] })).toEqual({ email: 4, name: -1, first: 1, last: 2, phone: 3, no: -1 });
    expect(guessColumns({ headers: ['Member Name', 'mobile_phone', 'E-mail Address', 'Opt Out'], rows: [] })).toEqual({ email: 2, name: 0, first: -1, last: -1, phone: 1, no: 3 });
  });
  it('sorts the rows', () => {
    const t = parsePeopleFile('First,Last,Email,Phone,Unsubscribed\nANNA,SMITH,Anna@X.com,(561) 555-0100,\nanna,,anna@x.com,,no\nVera,K,v@x.com,,yes\nNo,Mail,,561,\nBad,Mail,bad@mail,,\nOlga,,o@x.com,,false');
    expect(sortPeople(t, guessColumns(t))).toEqual({ people: [{ email: 'anna@x.com', name: 'Anna Smith', phone: '+15615550100' }, { email: 'o@x.com', name: 'Olga', phone: '' }], noEmail: 1, badEmail: 1, twice: 1, no: ['v@x.com'] });
  });
  it('leaves out someone unsubscribed in one row, even when another row says nothing', () => {
    const t = parsePeopleFile('Email,Unsubscribed\na@x.com,\na@x.com,yes');
    expect(sortPeople(t, guessColumns(t)).people).toEqual([]);
  });
  it('cleans addresses and names', () => {
    expect(['A@b.co ', 'a@b', 'a b@c.com', 'a..b@c.com', 'a@-b.com', 'mailto:a@b.com'].map(cleanEmail)).toEqual(['a@b.co', null, null, null, null, 'a@b.com']);
    expect(['MARY-ANN O\'NEIL', 'анна петрова', 'Anna McKay'].map(cleanName)).toEqual(["Mary-Ann O'Neil", 'Анна Петрова', 'Anna McKay']);
  });
  it('reads an old Windows file in Russian', () => {
    expect(decodeFile(new Uint8Array([0xc0, 0xed, 0xed, 0xe0]))).toBe('Анна');
    expect(decodeFile(new TextEncoder().encode('Анна'))).toBe('Анна');
  });
});
