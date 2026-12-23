import { readFileSync, readdirSync, statSync } from 'fs';
import { join, extname, resolve } from 'path';
import yaml from 'js-yaml';
import type { ActorType, FieldSchema, Invariant } from '$lib/types.js';

interface PropertyDef {
	type?: string;
	description?: string;
	enum?: string[];
}

interface DataSchemaDef {
	type?: string;
	properties?: Record<string, PropertyDef>;
	required?: string[];
	items?: {
		type?: string;
		properties?: Record<string, PropertyDef>;
		required?: string[];
	};
}

interface InvariantDef {
	name: string;
	rule: string;
}

interface ParameterDef {
	type?: string;
	properties?: Record<string, PropertyDef>;
	required?: string[];
	items?: {
		type?: string;
		properties?: Record<string, PropertyDef>;
		required?: string[];
	};
}

interface ProjectionDef {
	boundedContext: string;
	aggregate?: string;
	event: string;
	rule: string;
}

export interface EsdmDocument {
	apiVersion: string;
	kind: string;
	name: string;
	description?: string;
	scope?: {
		domain: string;
		boundedContext?: string;
		aggregate?: string;
	};
	/** data schema for commands, events */
	data?: DataSchemaDef;
	publishes?: string[];
	readModel?: string;
	actors?: string[];
	constraints?: InvariantDef[];
	/** state schema for aggregates */
	state?: DataSchemaDef;
	invariants?: InvariantDef[];
	/** result schema for queries */
	result?: DataSchemaDef;
	parameters?: ParameterDef;
	/** schema for read-models */
	schema?: DataSchemaDef;
	paradigm?: string;
	projections?: ProjectionDef[];
	type?: ActorType;
	responsibilities?: string[];
	backedBy?: string[];
	scenarios?: Record<string, unknown>[];
}

export interface DomainModelLoadResult {
	documents: EsdmDocument[];
	error: string | null;
}

function extractFields(schema: DataSchemaDef | undefined, extraRequired?: string[]): FieldSchema[] {
	if (!schema?.properties) return [];
	const required = new Set([...(schema.required ?? []), ...(extraRequired ?? [])]);
	return Object.entries(schema.properties).map(([name, prop]) => ({
		name,
		type: prop.type ?? 'unknown',
		description: prop.description,
		enum: prop.enum,
		required: required.has(name)
	}));
}

function extractInvariants(defs: InvariantDef[] | undefined): Invariant[] {
	if (!defs) return [];
	return defs.map((d) => ({ name: d.name, rule: d.rule }));
}

function readYamlFile(filePath: string): EsdmDocument[] {
	try {
		const content = readFileSync(filePath, 'utf-8');
		return yaml
			.loadAll(content)
			.filter(
				(document): document is EsdmDocument => document !== null && typeof document === 'object'
			);
	} catch {
		return [];
	}
}

function walkDir(dir: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			files.push(...walkDir(full));
		} else if (extname(entry) === '.yaml' && entry.endsWith('.esdm.yaml')) {
			files.push(full);
		}
	}
	return files;
}

export function loadEsdmDocs(dir: string): EsdmDocument[] {
	return walkDir(dir).flatMap(readYamlFile);
}

export function readDomainModel(configuredPath: string | undefined): DomainModelLoadResult {
	const modelPath = configuredPath?.trim();

	if (!modelPath) {
		return {
			documents: [],
			error: 'Please specify the path to the domain model.'
		};
	}

	try {
		const documents = loadEsdmDocs(resolve(modelPath));
		if (documents.length === 0) {
			return {
				documents,
				error: `Could not read domain model from ${modelPath}.`
			};
		}

		return { documents, error: null };
	} catch {
		return {
			documents: [],
			error: `Could not read domain model from ${modelPath}.`
		};
	}
}

// A strategic bounded context can exist before any aggregates are modeled.
export function getBoundedContextOptions(documents: EsdmDocument[]): string[] {
	const names = documents.flatMap((doc) => {
		if (doc.kind === 'bounded-context') return [doc.name];
		if (doc.kind === 'aggregate' && doc.scope?.boundedContext) return [doc.scope.boundedContext];
		return [];
	});
	return [...new Set(names)].sort((left, right) => left.localeCompare(right));
}

export function getDomainName(documents: EsdmDocument[], boundedContext: string): string {
	if (boundedContext) {
		const declaration = documents.find(
			(doc) => doc.kind === 'bounded-context' && doc.name === boundedContext
		);
		return (
			declaration?.scope?.domain ??
			documents.find((doc) => doc.scope?.boundedContext === boundedContext)?.scope?.domain ??
			''
		);
	}

	// Story-only projects need no bounded context. Do not silently choose between domains.
	const domains = new Set(
		documents.flatMap((doc) =>
			doc.kind === 'domain' ? [doc.name] : doc.scope?.domain ? [doc.scope.domain] : []
		)
	);
	return domains.size === 1 ? ([...domains][0] ?? '') : '';
}

export function findDomainStoryDocs(documents: EsdmDocument[], domain: string): EsdmDocument[] {
	return documents.filter(
		(doc) =>
			doc.apiVersion === 'schema.esdm.io/domain-storytelling/v1' &&
			doc.kind === 'domain-story' &&
			doc.scope?.domain === domain
	);
}

export { extractFields, extractInvariants };
