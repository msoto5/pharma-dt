import { useQuery } from '@tanstack/react-query';
import { getProvenance } from '../api/queryService';

export function useProvenance(productID: string | undefined) {
  return useQuery({
    queryKey: ['provenance', productID],
    queryFn: () => getProvenance(productID!),
    enabled: !!productID,
    staleTime: 30_000,
  });
}
