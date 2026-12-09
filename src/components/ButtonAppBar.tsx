import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { useAppDispatch, useAppSelector } from "../redux/hooks";
import { adjustInspect, adjustSelectRoute } from "../redux/inspectReducer";
import { MenuItem, Select } from "@mui/material";
import type { SelectChangeEvent } from "@mui/material";

export default function ButtonAppBar() {
  const isInspect = useAppSelector((state) => state.inspect.isInspect);
  const dispatch = useAppDispatch();

  const handleModeChange = (e: SelectChangeEvent) => {
    if (e.target.value === "inspect") {
      dispatch(adjustInspect());
    } else {
      dispatch(adjustSelectRoute());
    }
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            StepFree
          </Typography>

          <Select
            size="small"
            value={isInspect ? "inspect" : "select-route"}
            onChange={handleModeChange}
            sx={{
              color: "#ffffff",
              minWidth: 160,
              ".MuiOutlinedInput-notchedOutline": {
                borderColor: "rgba(255, 255, 255, 0.5)",
              },
              "&:hover .MuiOutlinedInput-notchedOutline": {
                borderColor: "#ffffff",
              },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                borderColor: "#f323af",
              },
              ".MuiSvgIcon-root": {
                color: "#ffffff",
              },
            }}
          >
            <MenuItem value="inspect">İnceleme Modu</MenuItem>
            <MenuItem value="select-route">Rota Oluştur</MenuItem>
          </Select>
        </Toolbar>
      </AppBar>
    </Box>
  );
}