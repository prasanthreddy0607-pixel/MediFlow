import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import App from './App';

// Mock canvas API (needed because App.tsx renders WebRTC mock using HTML5 canvas)
HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  fill: vi.fn(),
  stroke: vi.fn(),
  ellipse: vi.fn(),
  fillText: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
});

describe('App Component', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/doctors')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ doctors: [] }),
        });
      }
      if (url.includes('/api/appointments')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ appointments: [], redisLocks: [] }),
        });
      }
      if (url.includes('/api/admin/consent-audit')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ consents: [] }),
        });
      }
      if (url.includes('/api/admin/background-jobs')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ jobs: [] }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      });
    }));
  });

  it('renders the launch/hero page correctly', async () => {
    render(<App />);

    // Check header/logo text
    expect(screen.getByText('MediFlow India')).toBeInTheDocument();
    expect(screen.getAllByText('Digital Health Portal')[0]).toBeInTheDocument();

    // Check hero heading
    expect(screen.getByText('A Highly Concurrent')).toBeInTheDocument();

    // Check for role selections
    expect(screen.getByText('Patient')).toBeInTheDocument();
    expect(screen.getByText('Licensed Hospital')).toBeInTheDocument();
    expect(screen.getByText('Certified Doctor')).toBeInTheDocument();
    expect(screen.getByText('MoHFW Auditor')).toBeInTheDocument();

    // Settle pending fetch calls
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  it('allows selecting a role and rendering the corresponding login form', async () => {
    render(<App />);

    // Select Patient role
    const patientRoleBtn = screen.getByText('Patient').closest('button');
    expect(patientRoleBtn).toBeInTheDocument();
    fireEvent.click(patientRoleBtn!);

    // Should display Registered Email Address input field
    expect(screen.getByText('Registered Email Address')).toBeInTheDocument();

    // Fill in email
    const emailInput = screen.getByPlaceholderText('e.g. aarav.sharma@example.in');
    expect(emailInput).toBeInTheDocument();
    fireEvent.change(emailInput, { target: { value: 'test@example.in' } });
    expect(emailInput).toHaveValue('test@example.in');

    // Settle pending fetch calls
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });

  it('allows switching to Register mode', async () => {
    render(<App />);

    // Select Patient role
    const patientRoleBtn = screen.getByText('Patient').closest('button');
    fireEvent.click(patientRoleBtn!);

    // Click Register tab
    const registerTabBtn = screen.getByText('Register');
    fireEvent.click(registerTabBtn);

    // Should render patient registration form fields
    expect(screen.getByText('PATIENT FULL NAME')).toBeInTheDocument();
    expect(screen.getByText('AGE')).toBeInTheDocument();
    expect(screen.getByText('GENDER')).toBeInTheDocument();
    expect(screen.getByText('EMAIL ID')).toBeInTheDocument();

    // Settle pending fetch calls
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled();
    });
  });
});
