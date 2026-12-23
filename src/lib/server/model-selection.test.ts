import { describe, expect, it } from 'vitest';
import {
	findDomainStoryDocs,
	getBoundedContextOptions,
	getDomainName,
	type EsdmDocument
} from './esdm-loader.js';

const domain: EsdmDocument = {
	apiVersion: 'schema.esdm.io/core/v1',
	kind: 'domain',
	name: 'it-project'
};
const context: EsdmDocument = {
	apiVersion: 'schema.esdm.io/core/v1',
	kind: 'bounded-context',
	name: 'work-process',
	scope: { domain: 'it-project' }
};
const story: EsdmDocument = {
	apiVersion: 'schema.esdm.io/domain-storytelling/v1',
	kind: 'domain-story',
	name: 'work-item-rejection',
	scope: { domain: 'it-project' }
};
const aggregate: EsdmDocument = {
	apiVersion: 'schema.esdm.io/core/v1',
	kind: 'aggregate',
	name: 'work-item',
	scope: { domain: 'it-project', boundedContext: 'work-process' }
};

describe('strategic and story-only model selection', () => {
	it('finds stories for a declared context without aggregates', () => {
		const docs = [domain, context, story];
		expect(getBoundedContextOptions(docs)).toEqual(['work-process']);
		expect(findDomainStoryDocs(docs, getDomainName(docs, 'work-process'))).toEqual([story]);
	});

	it('finds stories when a single domain has no bounded context', () => {
		const docs = [story];
		expect(getBoundedContextOptions(docs)).toEqual([]);
		expect(findDomainStoryDocs(docs, getDomainName(docs, ''))).toEqual([story]);
	});

	it('preserves aggregate-derived options and removes duplicates', () => {
		expect(getBoundedContextOptions([aggregate])).toEqual(['work-process']);
		expect(getBoundedContextOptions([context, aggregate])).toEqual(['work-process']);
		expect(getDomainName([aggregate], 'work-process')).toBe('it-project');
	});

	it('does not silently select a domain when there are several without contexts', () => {
		const docs = [domain, story, { ...domain, name: 'other-domain' }];
		expect(getDomainName(docs, '')).toBe('');
	});
});
