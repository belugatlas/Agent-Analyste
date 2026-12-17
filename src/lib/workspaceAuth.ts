import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/spreadsheets',
];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Access token is strictly cached in memory only (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleWorkspaceSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Impossible de récupérer le jeton d\'accès Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getWorkspaceAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearWorkspaceToken = () => {
  cachedAccessToken = null;
};

export const workspaceLogout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};

async function gwsFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new WorkspaceAuthError('Session Google Workspace expirée. Veuillez vous reconnecter.', 401);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new WorkspaceAuthError(
      `Erreur API Google (${res.status}): ${errText || res.statusText}`,
      res.status
    );
  }

  return res.json();
}

export async function listDriveFiles(
  accessToken: string,
  filter: 'all' | 'docs' | 'sheets' | 'folders' = 'all',
  queryText = ''
): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];
  if (filter === 'docs') {
    clauses.push("mimeType = 'application/vnd.google-apps.document'");
  } else if (filter === 'sheets') {
    clauses.push("mimeType = 'application/vnd.google-apps.spreadsheet'");
  } else if (filter === 'folders') {
    clauses.push("mimeType = 'application/vnd.google-apps.folder'");
  }

  if (queryText.trim()) {
    const escaped = queryText.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${escaped}'`);
  }

  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id, name, mimeType, modifiedTime, webViewLink)',
    q: clauses.join(' and '),
  });

  const data = await gwsFetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );

  return Array.isArray(data.files) ? data.files : [];
}

export async function readGoogleDocText(
  accessToken: string,
  documentId: string
): Promise<{ title: string; content: string }> {
  const doc = await gwsFetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    accessToken
  );

  const chunks: string[] = [];
  const bodyContent = doc?.body?.content || [];

  for (const element of bodyContent) {
    if (element.paragraph?.elements) {
      const line = element.paragraph.elements
        .map((el: any) => el.textRun?.content || '')
        .join('');
      if (line.trim()) chunks.push(line.trimEnd());
    } else if (element.table?.tableRows) {
      for (const row of element.table.tableRows) {
        const cells = (row.tableCells || []).map((cell: any) =>
          (cell.content || [])
            .map((c: any) =>
              (c.paragraph?.elements || [])
                .map((el: any) => el.textRun?.content || '')
                .join('')
                .trim()
            )
            .join(' ')
        );
        chunks.push(cells.join(' | '));
      }
    }
  }

  return {
    title: doc.title || 'Document sans titre',
    content: chunks.join('\n') || '(Document vide)',
  };
}

export async function readGoogleSheetValues(
  accessToken: string,
  spreadsheetId: string
): Promise<{ title: string; sheetName: string; rows: string[][] }> {
  const meta = await gwsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=properties.title,sheets.properties.title`,
    accessToken
  );

  const title = meta?.properties?.title || 'Feuille sans titre';
  const firstSheetTitle = meta?.sheets?.[0]?.properties?.title;

  if (!firstSheetTitle) {
    return { title, sheetName: '', rows: [] };
  }

  const range = encodeURIComponent(`${firstSheetTitle}!A1:Z50`);
  const valuesRes = await gwsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken
  );

  return {
    title,
    sheetName: firstSheetTitle,
    rows: Array.isArray(valuesRes.values) ? valuesRes.values : [],
  };
}

export async function exportAnalysisToGoogleDoc(
  accessToken: string,
  title: string,
  markdownText: string
): Promise<{ documentId: string; url: string }> {
  const created = await gwsFetch('https://docs.googleapis.com/v1/documents', accessToken, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });

  const documentId = created.documentId;
  if (markdownText.trim()) {
    await gwsFetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: markdownText,
              },
            },
          ],
        }),
      }
    );
  }

  return {
    documentId,
    url: `https://docs.google.com/document/d/${documentId}/edit`,
  };
}

export async function exportAnalysisToGoogleSheet(
  accessToken: string,
  title: string,
  rows: (string | number)[][]
): Promise<{ spreadsheetId: string; url: string; sheetTitle: string }> {
  const created = await gwsFetch('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const firstSheetTitle = created?.sheets?.[0]?.properties?.title || 'Analyse';

  if (rows.length > 0) {
    const range = encodeURIComponent(`${firstSheetTitle}!A1`);
    await gwsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: rows,
        }),
      }
    );
  }

  return {
    spreadsheetId,
    sheetTitle: firstSheetTitle,
    url: created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}
