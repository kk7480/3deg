import { QueryCache, MutationCache, QueryClient } from "@tanstack/react-query";

// A 401 from any API call means the access-code session is gone (expired, or the code changed).
const onError = (err: unknown) => {
  if ((err as { status?: number })?.status === 401) window.dispatchEvent(new Event("seismo:unauthorized"));
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      retry: (count, err) => (err as { status?: number })?.status !== 401 && count < 1,
      refetchOnWindowFocus: false,
    },
  },
});
