/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// misskey.art独自: 承認制の新規登録

import { test } from './fixtures.js';
import { api } from './shared.js';
import { BASE_URL, locateMkInput, registerUser, resetState, signIn } from './utils.js';

test.describe('Signup approval', () => {
	test.beforeEach(async () => {
		await resetState();
		const admin = await registerUser('admin', 'pass', true);
		await api(BASE_URL, 'admin/update-meta', { i: admin.token, approvalRequiredForSignup: true });
		await api(BASE_URL, 'signup', { username: 'alice', password: 'alice1234', reason: 'test' });
	});

	test('sign in while waiting for approval', async ({ page }) => {
		// パスワードが違うときは、承認待ちだと分からないようにする
		await signIn(page, 'alice', 'wrong-password');
		await page.getByText('Incorrect password.').waitFor({ timeout: 10000 });
		await page.getByTestId('modal-dialog-ok').click();

		await locateMkInput(page, 'signin-password').fill('alice1234');
		await page.keyboard.press('Enter');
		await page.getByText('Account not approved yet').waitFor({ timeout: 10000 });
	});
});
