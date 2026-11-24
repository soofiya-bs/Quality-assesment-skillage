import { Readable } from 'node:stream';
import { adminRoute } from '@/lib/server/api';
import { workbookStream } from '@/lib/server/workbook';

export const GET = adminRoute(async () => {
  return new Response(Readable.toWeb(workbookStream()) as ReadableStream, { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="Feedback Responses.xlsx"', 'Cache-Control': 'no-store',
  } });
});
