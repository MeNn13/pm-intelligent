import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import ts from 'typescript';

const serverReferences = {
  'PMIntelligent.Domain': [],
  'PMIntelligent.Application': ['PMIntelligent.Domain'],
  'PMIntelligent.Infrastructure': ['PMIntelligent.Domain', 'PMIntelligent.Application'],
  'PMIntelligent.API': ['PMIntelligent.Domain', 'PMIntelligent.Application', 'PMIntelligent.Infrastructure'],
  'PMIntelligent.Aspire': ['PMIntelligent.API'],
};
const infrastructure = 'src/PMIntelligent.Infrastructure/';
const databasePackage = /^(Microsoft\.EntityFrameworkCore|Npgsql|Ardalis\.Specification\.EntityFrameworkCore|Aspire\.Npgsql\.EntityFrameworkCore)(\.|$)/i;
const databaseImport = /^\s*(?:global\s+)?using\s+(?:(?:static\s+)|(?:\w+\s*=\s*))?(?:global::)?(?:Microsoft\.EntityFrameworkCore|Npgsql|Ardalis\.Specification\.EntityFrameworkCore)\b/m;
const migrationType = /(?:\bclass\s+\w+\s*:\s*|\[\s*)(?:\w+\.)*(?:Migration(?:Attribute)?|ModelSnapshot)\b/;
const modelConfiguration = /:\s*(?:\w+\.)*IEntityTypeConfiguration\s*</;

const webapp = 'src/PMIntelligent.WebApp';
const webSource = resolve(webapp, 'src');
const layers = ['shared', 'entities', 'features', 'widgets', 'pages', 'app'];
const problems = [];

function checkProject(project) {
  const { Items: items } = JSON.parse(execFileSync('dotnet', [
    'msbuild', project, '-nologo', '-getItem:PackageReference,ProjectReference',
  ], { encoding: 'utf8' }));
  const name = basename(project, '.csproj');
  const allowed = serverReferences[name];
  for (const reference of items.ProjectReference) {
    const dependency = basename(reference.FullPath, '.csproj');
    if (allowed && (!allowed.includes(dependency)
      || (name === 'PMIntelligent.Aspire' && reference.IsAspireProjectResource !== 'true'))) {
      problems.push(`${project}: unexpected project reference to ${reference.Identity}`);
    }
  }
  for (const reference of items.PackageReference) {
    if (!project.startsWith(infrastructure) && databasePackage.test(reference.Identity)) {
      problems.push(`${project}: ${reference.Identity} belongs in Infrastructure`);
    }
  }
}

function checkServerSource(file) {
  if (file.toLowerCase().endsWith('.sql') && !file.startsWith(infrastructure)) {
    problems.push(`${file}: SQL belongs in Infrastructure`);
  }
  if (!file.endsWith('.cs')) return;

  const source = readFileSync(file, 'utf8');
  if (databaseImport.test(source) && !file.startsWith(infrastructure)) {
    problems.push(`${file}: database imports belong in Infrastructure`);
  }
  if (migrationType.test(source) && !file.startsWith(`${infrastructure}Data/Migrations/`)) {
    problems.push(`${file}: EF Core migrations belong in Infrastructure/Data/Migrations`);
  }
  if (modelConfiguration.test(source) && !file.startsWith(`${infrastructure}Configurations/`)) {
    problems.push(`${file}: EF Core model configurations belong in Infrastructure/Configurations`);
  }
}

function checkWebSource(file, compilerOptions, resolutionCache) {
  const [layer, slice] = relative(webSource, file).split(sep);
  const layerIndex = layers.indexOf(layer);
  if (layerIndex === -1) {
    problems.push(`${file}: source files belong in an FSD layer`);
    return;
  }

  const source = readFileSync(file, 'utf8');
  for (const { fileName: specifier, pos } of ts.preProcessFile(source, true, true).importedFiles) {
    const module = ts.resolveModuleName(specifier, resolve(file), compilerOptions, ts.sys, resolutionCache).resolvedModule;
    const target = module?.resolvedFileName ?? (specifier.startsWith('.') && resolve(dirname(file), specifier));
    if (!target) continue;

    const targetPath = relative(webSource, target);
    const parts = targetPath.split(sep);
    if (isAbsolute(targetPath) || parts[0] === '..' || parts.length < 2) continue;

    const [targetLayer, targetSlice, entry] = parts;
    const line = source.slice(0, pos).split('\n').length;
    const location = `${file}:${line}: ${specifier}`;
    const internalImport = targetLayer === layer && (targetSlice === slice || layer === 'app' || layer === 'shared');
    const targetLayerIndex = layers.indexOf(targetLayer);
    if (internalImport) {
      if (!specifier.startsWith('.')) problems.push(`${location} must use a relative path for an internal import`);
    } else if (targetLayerIndex === -1 || targetLayerIndex >= layerIndex) {
      problems.push(`${location} imports outside its own slice or a lower FSD layer`);
    } else if (parts.length !== 3 || !/^index\.[jt]sx?$/.test(entry)) {
      problems.push(`${location} must import the public index of the target slice or shared segment`);
    }
  }
}

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'src'], {
  encoding: 'utf8',
}).split('\0').filter(file => file && existsSync(file));

const config = ts.getParsedCommandLineOfConfigFile(resolve(webapp, 'tsconfig.json'), {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: diagnostic => {
    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
  },
});
const cache = ts.createModuleResolutionCache(process.cwd(), path => path, config.options);

for (const file of files) {
  if (file.startsWith(`${webapp}/src/`)) {
    if (/\.[jt]sx?$/.test(file) && !file.endsWith('.d.ts')) checkWebSource(file, config.options, cache);
  } else if (file.endsWith('.csproj')) {
    checkProject(file);
  } else {
    checkServerSource(file);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Server and WebApp architecture checks passed.');
}
