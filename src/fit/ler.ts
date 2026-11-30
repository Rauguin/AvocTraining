import { Decoder, Stream } from "@garmin/fitsdk";

/** Relê um arquivo FIT e devolve as mensagens (usado nos testes e no script de verificação). */
export function lerFit(bytes: Uint8Array) {
  const d = new Decoder(Stream.fromByteArray(bytes));
  const isFIT = d.isFIT();
  const integro = d.checkIntegrity();
  const { messages, errors } = d.read({ convertTypesToStrings: true, expandSubFields: false });
  return { isFIT, integro, messages, errors };
}
