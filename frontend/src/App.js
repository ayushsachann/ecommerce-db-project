import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import 'bootstrap/dist/css/bootstrap.min.css';
import { Toaster, toast } from 'react-hot-toast';

function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortOrder, setSortOrder] = useState('default');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      setIsLoading(true);
      try {
        const response = await axios.get('http://127.0.0.1:5000/api/products');
        setProducts(response.data);
      } catch (error) {
        console.error("There was an error fetching the products!", error);
        toast.error("Could not fetch products.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchProducts();
  }, []);

  const filteredAndSortedProducts = useMemo(() => {
    let result = [...products];

    if (selectedCategory !== 'All') {
      result = result.filter(p => p.category === selectedCategory);
    }

    if (sortOrder === 'price-asc') {
      result.sort((a, b) => a.price - b.price);
    } else if (sortOrder === 'price-desc') {
      result.sort((a, b) => b.price - a.price);
    }

    return result;
  }, [products, selectedCategory, sortOrder]);

  const categories = useMemo(() => ['All', ...new Set(products.map(p => p.category))], [products]);

  const handleAddToCart = (productToAdd) => {
    const existingItem = cart.find(item => item.variant_id === productToAdd.variant_id);
    if (existingItem) {
      setCart(cart.map(item =>
        item.variant_id === productToAdd.variant_id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, { ...productToAdd, quantity: 1 }]);
    }
    toast.success(`${productToAdd.name} added to cart!`);
  };

  const handleRemoveFromCart = (variantIdToRemove) => {
    const itemToRemove = cart.find(item => item.variant_id === variantIdToRemove);
    if (itemToRemove.quantity > 1) {
      setCart(cart.map(item =>
        item.variant_id === variantIdToRemove
          ? { ...item, quantity: item.quantity - 1 }
          : item
      ));
    } else {
      setCart(cart.filter(item => item.variant_id !== variantIdToRemove));
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error("Your cart is empty!");
      return;
    }
    const orderPayload = {
      customer_id: 1,
      items: cart.map(item => ({
        variant_id: item.variant_id,
        quantity: item.quantity
      }))
    };
    try {
      const response = await axios.post('http://127.0.0.1:5000/api/orders', orderPayload);
      toast.success(`Order placed! ID: ${response.data.order_id}`);
      setCart([]);
      const productsResponse = await axios.get('http://127.0.0.1:5000/api/products');
      setProducts(productsResponse.data);
    } catch (error) {
      console.error("There was an error placing the order!", error.response?.data?.error);
      toast.error(`Order failed: ${error.response?.data?.error || 'Unknown error'}`);
    }
  };

  const cartItemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotalPrice = cart.reduce((total, item) => total + item.quantity * item.price, 0);

  return (
    <div>
      <Toaster position="top-right" />

      <nav className="navbar navbar-dark bg-dark">
        <div className="container-fluid">
          <a className="navbar-brand" href="#">Awesome Indian Store</a>
          <span className="navbar-text text-white">
            Cart: {cartItemCount} items | Total: ₹{cartTotalPrice.toFixed(2)}
          </span>
        </div>
      </nav>

      <div className="container mt-4">
        <div className="row mb-4">
          <div className="col">
            <h2>Shopping Cart</h2>
            {cart.length === 0 ? (
              <p>Your cart is empty.</p>
            ) : (
              <div>
                <ul className="list-group mb-3">
                  {cart.map(item => (
                    <li key={item.variant_id} className="list-group-item d-flex justify-content-between align-items-center">
                      <div>
                        {item.name}
                        <small className="d-block text-muted">
                          {item.attributes && Object.entries(item.attributes).map(([key, value]) => `${key.charAt(0).toUpperCase() + key.slice(1)}: ${value}`).join(' | ')}
                        </small>
                      </div>
                      <div>
                        <span className="badge bg-primary rounded-pill me-3">{item.quantity}</span>
                        <button className="btn btn-danger btn-sm" onClick={() => handleRemoveFromCart(item.variant_id)}>Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <button className="btn btn-success btn-lg" onClick={handleCheckout}>Place Order</button>
              </div>
            )}
          </div>
        </div>

        <div className="row mb-4 p-3 bg-light rounded">
          <div className="col-md-6">
            <label htmlFor="category-filter" className="form-label">Filter by Category</label>
            <select
              id="category-filter"
              className="form-select"
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
            >
              {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </div>
          <div className="col-md-6">
            <label htmlFor="sort-order" className="form-label">Sort by Price</label>
            <select
              id="sort-order"
              className="form-select"
              value={sortOrder}
              onChange={e => setSortOrder(e.target.value)}
            >
              <option value="default">Default</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="row">
          <div className="col"><h1 className="mb-4">Products</h1></div>
        </div>
        <div className="row">
          {isLoading ? (
            <div className="col text-center">
              <div className="spinner-border" role="status">
                <span className="visually-hidden">Loading...</span>
              </div>
            </div>
          ) : (
            filteredAndSortedProducts.map(product => (
              <div key={product.variant_id} className="col-md-4 mb-4">
                <div className="card h-100">
                  <img src={product.image_url} className="card-img-top" alt={product.name} style={{ height: '200px', objectFit: 'cover' }} />
                  <div className="card-body d-flex flex-column">
                    <h5 className="card-title">{product.name}</h5>
                    <div className="card-subtitle mb-2 text-muted">
                      {product.attributes && Object.entries(product.attributes).map(([key, value]) => (
                        <div key={key} style={{ fontSize: '0.9em' }}>
                          <strong>{key.charAt(0).toUpperCase() + key.slice(1)}:</strong> {String(value)}
                        </div>
                      ))}
                    </div>
                    <p className="card-text mt-2 flex-grow-1">{product.description}</p>
                    <p className="card-text fs-5">₹{product.price}</p>
                    <button className="btn btn-primary mt-auto" onClick={() => handleAddToCart(product)} disabled={product.stock_quantity === 0}>
                      {product.stock_quantity > 0 ? 'Add to Cart' : 'Out of Stock'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default App;