import { test, expect } from '@playwright/test';

test.describe('Projects Filter Bar', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
    });

    test('defaults to Live Projects filter on initial load and highlights Advent of Code', async ({ page }) => {
        const liveBtn = page.locator('.filter-btn[data-filter="live"]');
        await expect(liveBtn).toHaveClass(/active/);

        const visibleProjects = page.locator('#section-projects .project:not(.hidden)');
        await expect(visibleProjects).toHaveCount(6);

        const hiddenProjects = page.locator('#section-projects .project.hidden');
        await expect(hiddenProjects).toHaveCount(3);

        // Verify Advent of Code sorts to the top and receives Featured spotlight
        const firstVisible = visibleProjects.first();
        await expect(firstVisible).toHaveAttribute('href', 'https://github.com/rdrapeau/aoc');
        await expect(firstVisible).toHaveClass(/\bproject-spotlight\b/);
    });

    test('filters to In Development projects when clicked', async ({ page }) => {
        await page.click('.filter-btn[data-filter="in-dev"]');

        const inDevBtn = page.locator('.filter-btn[data-filter="in-dev"]');
        await expect(inDevBtn).toHaveClass(/active/);

        const visibleProjects = page.locator('#section-projects .project:not(.hidden)');
        await expect(visibleProjects).toHaveCount(3);

        // Verify only in-dev items are shown
        const statuses = await visibleProjects.evaluateAll(els => els.map(e => e.getAttribute('data-status')));
        expect(statuses.every(s => s === 'in-dev')).toBe(true);
    });

    test('filters to All projects when All button is clicked', async ({ page }) => {
        await page.click('.filter-btn[data-filter="all"]');

        const allBtn = page.locator('.filter-btn[data-filter="all"]');
        await expect(allBtn).toHaveClass(/active/);

        const visibleProjects = page.locator('#section-projects .project:not(.hidden)');
        await expect(visibleProjects).toHaveCount(9);

        const hiddenProjects = page.locator('#section-projects .project.hidden');
        await expect(hiddenProjects).toHaveCount(0);
    });

    test('switches between filters repeatedly without layout glitches', async ({ page }) => {
        await page.click('.filter-btn[data-filter="in-dev"]');
        await expect(page.locator('#section-projects .project:not(.hidden)')).toHaveCount(3);

        await page.click('.filter-btn[data-filter="live"]');
        await expect(page.locator('#section-projects .project:not(.hidden)')).toHaveCount(6);

        await page.click('.filter-btn[data-filter="all"]');
        await expect(page.locator('#section-projects .project:not(.hidden)')).toHaveCount(9);
    });
});
