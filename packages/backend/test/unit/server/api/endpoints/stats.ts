/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { GlobalModule } from '@/GlobalModule.js';
import StatsEndpoint from '@/server/api/endpoints/stats.js';
import { DI } from '@/di-symbols.js';
import type NotesChart from '@/core/chart/charts/notes.js';
import type UsersChart from '@/core/chart/charts/users.js';
import type { InstancesRepository, NoteReactionsRepository } from '@/models/_.js';
import type { TestingModule } from '@nestjs/testing';

// misskey.art独自: リアクションが多いサーバーでは、全件を数えずに推定の件数を返す
describe('stats endpoint', () => {
	let app: TestingModule;
	let noteReactionsRepository: NoteReactionsRepository;
	let endpoint: StatsEndpoint;

	/** PostgreSQLが持っている推定の行数を書き換える */
	async function setEstimate(rows: number) {
		await noteReactionsRepository.query('UPDATE pg_class SET reltuples = $1 WHERE oid = \'note_reaction\'::regclass', [rows]);
	}

	beforeAll(async () => {
		app = await Test.createTestingModule({ imports: [GlobalModule] }).compile();
		app.enableShutdownHooks();

		noteReactionsRepository = app.get<NoteReactionsRepository>(DI.noteReactionsRepository);
		const chart = { getChart: async () => ({ local: { total: [0] }, remote: { total: [0] } }) };
		endpoint = new StatsEndpoint(
			app.get<InstancesRepository>(DI.instancesRepository),
			noteReactionsRepository,
			chart as unknown as NotesChart,
			chart as unknown as UsersChart,
		);
	});

	afterEach(async () => {
		await noteReactionsRepository.query('ANALYZE note_reaction');
	});

	afterAll(async () => {
		await app.close();
	});

	test('推定の件数が多ければ、数えずに推定の件数を返す', async () => {
		await setEstimate(1_000_000);
		const count = vi.spyOn(noteReactionsRepository, 'count');

		await expect(endpoint.exec({}, null, null)).resolves.toMatchObject({ reactionsCount: 1_000_000 });
		expect(count).not.toHaveBeenCalled();
	});

	test.each([
		['推定の件数が少なければ', 999_999],
		['推定の件数がまだ無ければ', -1],
	])('%s、数えた件数を返してキャッシュする', async (_, estimate) => {
		await setEstimate(estimate);
		const count = vi.spyOn(noteReactionsRepository, 'count').mockResolvedValue(3);

		await expect(endpoint.exec({}, null, null)).resolves.toMatchObject({ reactionsCount: 3 });
		expect(count).toHaveBeenCalledWith({ cache: 3600000 });
	});
});
