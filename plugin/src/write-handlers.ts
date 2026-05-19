import { handleWriteCreateRequest } from "./write-create";
import { handleWriteModifyRequest } from "./write-modify";
import { handleWriteStyleRequest } from "./write-styles";
import { handleWriteVariableRequest } from "./write-variables";
import { handleWriteComponentRequest } from "./write-components";
import { handleWritePrototypeRequest } from "./write-prototype";
import { handleWritePageRequest } from "./write-page";
import { recordActivity } from "./activity-log";

const dispatch = async (request: any) =>
  (await handleWriteCreateRequest(request)) ??
  (await handleWriteModifyRequest(request)) ??
  (await handleWriteStyleRequest(request)) ??
  (await handleWriteVariableRequest(request)) ??
  (await handleWriteComponentRequest(request)) ??
  (await handleWritePrototypeRequest(request)) ??
  (await handleWritePageRequest(request));

export const handleWriteRequest = async (request: any) => {
  const started = Date.now();
  try {
    const response = await dispatch(request);
    // Only record successful matches — handlers that returned null indicate
    // the request wasn't a write at all.
    if (response) recordActivity(request, response, started);
    return response;
  } catch (error) {
    recordActivity(request, undefined, started, error);
    throw error;
  }
};
