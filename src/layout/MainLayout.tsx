import Box from '@mui/material/Box'
import ButtonAppBar from '../components/ButtonAppBar'
import { Outlet } from 'react-router-dom'

function MainLayout() {
  return (
    <Box sx={{ display: 'grid', gridTemplateRows: 'auto minmax(0, 1fr)', height: '100dvh' }}>
        <ButtonAppBar/>
        <Outlet/>
    </Box>
  )
}

export default MainLayout
