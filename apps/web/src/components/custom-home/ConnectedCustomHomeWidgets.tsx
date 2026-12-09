import { CustomHomeWidgets } from "./CustomHomeWidgets";
import { useCustomHomeData } from "./dashboardData";

export function ConnectedCustomHomeWidgets() {
  const data = useCustomHomeData();
  return <CustomHomeWidgets data={data} />;
}
