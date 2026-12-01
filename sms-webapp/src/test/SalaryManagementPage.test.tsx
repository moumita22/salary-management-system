import '@testing-library/jest-dom/vitest';
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthProvider } from '../context/AuthContext.js';
import SalaryManagementPage from '../pages/SalaryManagementPage.js';
import { getCurrentPayPeriod, formatPayPeriod } from '../utils/index.js';
import * as api from '../services/api.js';

describe('SalaryManagementPage Default Pay Period', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 1, 9, 0, 0)); // December 1, 2026
    localStorage.setItem('sms_token', 'valid-mock-bearer-token');
    localStorage.setItem('sms_username', 'admin');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('getCurrentPayPeriod returns the current calendar month and year', () => {
    expect(getCurrentPayPeriod()).toEqual({ month: 12, year: 2026 });
    expect(formatPayPeriod(12, 2026)).toBe('December 2026');
  });

  it('initializes header picker and API queries to the current month instead of November', async () => {
    vi.spyOn(api, 'getCurrentUser').mockResolvedValue({
      user: { id: 1, username: 'admin', role: 'ADMIN' },
    });
    vi.spyOn(api, 'getDepartments').mockResolvedValue([]);
    const metricsSpy = vi.spyOn(api, 'getSalaryMetrics').mockResolvedValue({
      total_eligible: 0,
      total_records: 0,
      draft_count: 0,
      paid_count: 0,
      total_gross: 0,
      total_net: 0,
      status: 'EMPTY',
    });
    const employeesSpy = vi.spyOn(api, 'getEmployees').mockResolvedValue({
      data: [],
      pagination: {
        total: 0,
        page: 1,
        limit: 25,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      },
    });
    const exitsSpy = vi.spyOn(api, 'getExitingEmployees').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/salary_management']}>
        <AuthProvider>
          <SalaryManagementPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('December 2026')).toBeInTheDocument();
    expect(screen.queryByText('November 2026')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(metricsSpy).toHaveBeenCalledWith(expect.objectContaining({ month: 12, year: 2026 }));
      expect(employeesSpy).toHaveBeenCalledWith(expect.objectContaining({ month: 12, year: 2026 }));
    });

    fireEvent.click(screen.getByRole('button', { name: /Exits/i }));

    await waitFor(() => {
      expect(exitsSpy).toHaveBeenCalledWith(expect.objectContaining({ month: 12, year: 2026 }));
    });
  });
});
