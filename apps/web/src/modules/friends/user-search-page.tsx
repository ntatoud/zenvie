import { USER_SEARCH_MAX_LENGTH } from "@zenvie/contracts/friends/user-search";
import { m } from "@zenvie/i18n/messages";
import { SearchInput } from "@zenvie/ui/search-input";

import { BackButton } from "#/modules/app/back-button.tsx";
import { PageHeader } from "#/modules/app/page-header.tsx";
import { UserSearchResults } from "#/modules/friends/user-search-results.tsx";

export const UserSearchPage = ({
  onSearch,
  query,
}: {
  readonly onSearch: (query: string) => void;
  readonly query: string;
}) => {
  const searched = query.trim().slice(0, USER_SEARCH_MAX_LENGTH);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <PageHeader
        back={<BackButton label={m.friends_back()} to="/friends" />}
        title={m.friends_search_title()}
      />
      <SearchInput
        aria-label={m.friends_search_label()}
        defaultValue={searched}
        maxLength={USER_SEARCH_MAX_LENGTH}
        onSearch={onSearch}
        placeholder={m.friends_search_label()}
      />
      <UserSearchResults query={searched} />
    </div>
  );
};
