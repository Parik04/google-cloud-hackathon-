import { describe, expect, it } from 'vitest';
import { merchantKey, displayName } from '../normalize';

describe('merchantKey', () => {
  it.each([
    ['UPI-SWIGGY-swiggy@icici-412345678901-Payment', 'swiggy'],
    ['UPI-RAMESH KUMAR-rameshk@okhdfc-412398765432-Rent', 'ramesh kumar'],
    ['NEFT CR-ACME TECH PVT LTD-SALARY OCT', 'acme tech'],
    ['POS 4321XXXXXXXX9876 BIGBASKET', 'bigbasket'],
    ['DOORDASH*CHIPOTLE', 'doordash chipotle'],
    ['Zelle payment to JOHN SMITH 123456', 'john smith'],
    ['ACME CORP PAYROLL PPD ID: 9876543', 'acme payroll'],
    ['NETFLIX.COM', 'netflix'],
    ['SQ *BLUE BOTTLE', 'blue bottle'],
    ['TESCO STORES 3021', 'tesco stores'],
    ['TFL TRAVEL CH', 'tfl travel ch'],
    ['DELIVEROO', 'deliveroo'],
    ['FPI ACME LTD SALARY', 'acme salary'],
    ['SO JANE DOE RENT', 'jane doe rent'],
    ['SAINSBURYS S/MKT', 'sainsburys mkt'],
  ])('%s -> %s', (raw, key) => expect(merchantKey(raw)).toBe(key));

  it('is stable across reference numbers', () => {
    expect(merchantKey('UPI-SWIGGY-swiggy@icici-400000000001-Payment')).toBe(merchantKey('UPI-SWIGGY-swiggy@icici-499999999999-Payment'));
  });
  it('never returns empty', () => expect(merchantKey('123456 ***')).toBe('unknown'));
  it('displayName title-cases', () => expect(displayName('doordash chipotle')).toBe('Doordash Chipotle'));
});
