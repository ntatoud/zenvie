import { Schema } from "effect";

import {
  DataExport,
  DataExportInput,
  dataExportFileName,
} from "@zenvie/contracts/auth/data-export";
import { useMutation } from "@zenvie/effect-query/use-mutation";
import { m } from "@zenvie/i18n/messages";

import { api } from "#/lib/api.ts";
import { downloadFile } from "#/modules/account/download-file.ts";
import { confirmedByPassword } from "#/modules/account/password-confirmation.tsx";

const decodeDataExportInput = Schema.decodeSync(DataExportInput);

// Back to the JSON the server sent, which the file holds as is.
const encodeDataExport = Schema.encodeSync(Schema.toCodecJson(DataExport));

const JSON_INDENT = 2;

export const useDownloadDataExport = () => {
  const exportMyData = useMutation(api.me.export.mutationOptions());

  const download = async (
    value: typeof DataExportInput.Encoded
  ): Promise<void> => {
    const dataExport = await confirmedByPassword(
      exportMyData.mutate({ payload: decodeDataExportInput(value) }),
      m.account_export_failed()
    );

    downloadFile(
      dataExportFileName(dataExport),
      JSON.stringify(encodeDataExport(dataExport), null, JSON_INDENT),
      "application/json"
    );
  };

  return { download, isPending: exportMyData.isPending };
};
