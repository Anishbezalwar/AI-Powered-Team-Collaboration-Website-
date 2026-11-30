import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
];

test.describe('WorkNexus End-to-End, Accessibility & Responsive Audit', () => {
  test('Public Landing & Login pages render cleanly, pass WCAG 2.2 AA critical checks, and report Web Vitals', async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      (window as any).__anixVitals = { lcp: 0, cls: 0 };
      try {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) (window as any).__anixVitals.lcp = Math.round(last.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });

        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as any[]) {
            if (!entry.hadRecentInput) (window as any).__anixVitals.cls += entry.value || 0;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Everything Your Team Needs\. One Secure Workspace\./i })
    ).toBeVisible();
    await page.waitForTimeout(350);

    const landingVitals = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      return {
        ttfbMs: nav ? Math.round(nav.responseStart) : 0,
        domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
        loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
        lcpMs: (window as any).__anixVitals?.lcp || 0,
        cls: Number(((window as any).__anixVitals?.cls || 0).toFixed(4)),
      };
    });

    const landingAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const landingSerious = landingAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(landingSerious).toEqual([]);

    // Navigate to Login via Hero CTA
    await page.getByRole('button', { name: 'Explore WorkNexus' }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

    const loginAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const loginSerious = loginAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(loginSerious).toEqual([]);

    console.log('AUDIT_PUBLIC:', JSON.stringify({
      landingVitals,
      landingViolationsTotal: landingAxe.violations.length,
      landingCriticalSerious: landingSerious.length,
      loginViolationsTotal: loginAxe.violations.length,
      loginCriticalSerious: loginSerious.length,
    }));

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('Full authenticated workspace flow: login -> dashboard a11y -> assign task -> board -> analytics -> admin + 7 viewports', async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');

    await page.getByLabel(/Corporate email/i).fill('owner@acme.com');
    await page.getByLabel(/^Password/i).fill('Password12345!');
    await page.getByRole('button', { name: /Sign In to WorkNexus/i }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole('button', { name: 'Assign Task' }).first()).toBeVisible();
    await page.waitForTimeout(300);

    const appAxe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const appSerious = appAxe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    expect(appSerious).toEqual([]);

    const overflowResults: Record<string, boolean> = {};
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(100);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      overflowResults[vp.name] = hasOverflow;
      expect(hasOverflow, `Horizontal overflow on ${vp.name}`).toBe(false);
    }

    await page.setViewportSize({ width: 1280, height: 800 });

    // Assign Task workflow (Section 8 UI check)
    await page.getByRole('button', { name: 'Assign Task' }).first().click();
    const assignDialog = page.getByRole('dialog', { name: 'Assign Task' });
    await expect(assignDialog).toBeVisible();
    const taskTitle = `E2E Verified Task ${Date.now()}`;
    await assignDialog.getByLabel(/Task title/i).fill(taskTitle);
    await assignDialog.getByRole('button', { name: 'Assign task', exact: true }).click();
    await expect(assignDialog).toBeHidden();

    // Navigate Assigned by Me & verify created task + assignment history, then clean up temporary E2E task
    await page.getByRole('button', { name: 'Assigned by Me' }).first().click();
    await expect(page).toHaveURL(/\/app\/assigned-by-me$/);
    await expect(page.getByText(taskTitle).first()).toBeVisible();
    await expect(page.getByText('Assignment History')).toBeVisible();

    await page.getByRole('row').filter({ hasText: taskTitle }).getByRole('button', { name: 'Details' }).click();
    const drawerDialog = page.getByRole('dialog').last();
    await expect(drawerDialog.getByRole('button', { name: 'Delete' })).toBeVisible();
    await drawerDialog.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: /Delete issue permanently/i }).getByRole('button', { name: 'Delete issue' }).click();
    await expect(page.getByRole('row').filter({ hasText: taskTitle })).toBeHidden();

    // Projects -> 5-column Board
    await page.getByRole('button', { name: 'Projects' }).first().click();
    await expect(page).toHaveURL(/\/app\/projects$/);
    await page.getByRole('button', { name: 'Board' }).first().click();
    await expect(page).toHaveURL(/\/board$/);
    await expect(page.getByText('To Do', { exact: true })).toBeVisible();

    // Chat, Docs, Analytics, Notifications, Security, Admin
    await page.getByRole('button', { name: 'Chat' }).first().click();
    await expect(page).toHaveURL(/\/app\/chat/);

    await page.getByRole('button', { name: 'Knowledge' }).first().click();
    await expect(page).toHaveURL(/\/app\/docs/);

    await page.getByRole('button', { name: 'Analytics' }).first().click();
    await expect(page).toHaveURL(/\/app\/analytics$/);
    await expect(page.getByRole('heading', { name: /Workspace Analytics/i })).toBeVisible();

    await page.getByRole('button', { name: 'Security' }).first().click();
    await expect(page).toHaveURL(/\/app\/settings\/security$/);

    await page.getByRole('button', { name: 'Administration' }).first().click();
    await expect(page).toHaveURL(/\/app\/admin\/audit$/);
    await expect(page.getByText(/VERIFIED_TAMPER_FREE/)).toBeVisible();

    console.log('AUDIT_APP:', JSON.stringify({
      appViolationsTotal: appAxe.violations.length,
      appCriticalSerious: appSerious.length,
      overflowResults,
    }));

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
