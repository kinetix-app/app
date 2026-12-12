const fs = require('fs');
const path = require('path');
const { withStringsXml, AndroidConfig } = require('expo/config-plugins');

function resolveGoogleServicesPath(projectRoot) {
  const configured = process.env.GOOGLE_SERVICES_JSON?.trim() || './google-services.json';
  const candidate = path.isAbsolute(configured)
    ? configured
    : path.resolve(projectRoot, configured);
  return fs.existsSync(candidate) ? candidate : null;
}

function extractFirebaseStrings(rawJson, packageName) {
  const parsed = JSON.parse(rawJson);
  const projectInfo = parsed?.project_info ?? {};
  const clients = Array.isArray(parsed?.client) ? parsed.client : [];
  const matchingClient =
    clients.find(
      (entry) => entry?.client_info?.android_client_info?.package_name === packageName,
    ) ?? clients[0];

  const appId = matchingClient?.client_info?.mobilesdk_app_id;
  const apiKey = matchingClient?.api_key?.[0]?.current_key;
  const projectId = projectInfo.project_id;
  const projectNumber = projectInfo.project_number;
  const storageBucket = projectInfo.storage_bucket;

  if (!appId || !apiKey || !projectId || !projectNumber) {
    throw new Error(
      'google-services.json is missing required Firebase fields (project_id, project_number, mobilesdk_app_id, or current_key).',
    );
  }

  const entries = [
    { name: 'google_app_id', value: String(appId) },
    { name: 'gcm_defaultSenderId', value: String(projectNumber) },
    { name: 'google_api_key', value: String(apiKey) },
    { name: 'project_id', value: String(projectId) },
  ];
  if (storageBucket) {
    entries.push({ name: 'google_storage_bucket', value: String(storageBucket) });
  }
  return entries;
}

/**
 * Injects Firebase string resources from google-services.json during Android prebuild
 * when present, while keeping standalone/CI builds working without secret files.
 */
function withAndroidFirebasePush(config) {
  return withStringsXml(config, (mod) => {
    const projectRoot = mod.modRequest.projectRoot;
    const filePath = resolveGoogleServicesPath(projectRoot);
    if (!filePath) return mod;

    const packageName = config.android?.package ?? 'cat.udl.kinetix';
    const entries = extractFirebaseStrings(fs.readFileSync(filePath, 'utf8'), packageName);
    for (const entry of entries) {
      mod.modResults = AndroidConfig.Strings.setStringItem(
        [
          {
            $: { name: entry.name, translatable: 'false' },
            _: entry.value,
          },
        ],
        mod.modResults,
      );
    }
    return mod;
  });
}

module.exports = withAndroidFirebasePush;
module.exports.extractFirebaseStrings = extractFirebaseStrings;
