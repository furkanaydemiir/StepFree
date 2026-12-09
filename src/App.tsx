import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import MainLayout from './layout/MainLayout'
import MapView from './components/MapView'
function App() {

   const router = createBrowserRouter([{
     path:"/",
     element:<MainLayout/>,
     children:[
      {index:true,element:<MapView/>}
     ]
   }])

  return (
    <RouterProvider router={router}></RouterProvider>
  )
}

export default App
