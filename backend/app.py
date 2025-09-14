import os
import psycopg2
from flask import Flask, jsonify, request # <-- Import request
from flask_cors import CORS


# --- DATABASE CONNECTION ---
def get_db_connection():
    conn = psycopg2.connect(
        host="localhost",
        database="ecommerce_db",
        user="postgres",
        password="psql123" # <-- Make sure this is still your correct password
    )
    return conn

# --- APP SETUP ---
app = Flask(__name__)
CORS(app)

# --- API ROUTES ---

# In app.py, replace the get_products function with this one.

@app.route('/api/products')
def get_products():
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT
            pv.variant_id, p.product_id, p.name, p.description, p.category,
            pv.price, pv.stock_quantity, pv.attributes,
            p.image_url -- <-- ADD THIS LINE
        FROM Products p
        JOIN ProductVariants pv ON p.product_id = pv.product_id
        ORDER BY p.name, pv.variant_id;
    """)
    products = cur.fetchall()
    cur.close()
    conn.close()

    products_list = []
    for product_tuple in products:
        products_list.append({
            "variant_id": product_tuple[0], "product_id": product_tuple[1], "name": product_tuple[2],
            "description": product_tuple[3], "category": product_tuple[4], "price": float(product_tuple[5]),
            "stock_quantity": product_tuple[6], "attributes": product_tuple[7],
            "image_url": product_tuple[8] # <-- ADD THIS LINE
        })
    return jsonify(products_list)

# --- NEW: ROUTE TO CREATE AN ORDER (THE TRANSACTION!) ---
@app.route('/api/orders', methods=['POST'])
def create_order():
    # 1. Get the data sent from the client (e.g., our future React app)
    order_data = request.get_json()
    customer_id = order_data['customer_id']
    items = order_data['items'] # This will be a list of {"variant_id": ..., "quantity": ...}

    conn = None # Initialize conn to None
    try:
        # 2. Connect to the database
        conn = get_db_connection()
        cur = conn.cursor()

        # === THIS IS THE START OF OUR TRANSACTION ===
        # 3. Create a new order and get its ID
        cur.execute(
            "INSERT INTO Orders (customer_id, status) VALUES (%s, %s) RETURNING order_id;",
            (customer_id, 'Pending')
        )
        order_id = cur.fetchone()[0]

        total_order_amount = 0

        # 4. Loop through each item in the order
        for item in items:
            # 4a. Get the current price and stock of the variant
            cur.execute(
                "SELECT price, stock_quantity FROM ProductVariants WHERE variant_id = %s;",
                (item['variant_id'],)
            )
            variant_data = cur.fetchone()
            price_at_purchase = variant_data[0]
            current_stock = variant_data[1]

            # 4b. Check if there is enough stock
            if current_stock < item['quantity']:
                raise Exception(f"Not enough stock for variant ID {item['variant_id']}")

            # 4c. Update the stock quantity
            new_stock = current_stock - item['quantity']
            cur.execute(
                "UPDATE ProductVariants SET stock_quantity = %s WHERE variant_id = %s;",
                (new_stock, item['variant_id'])
            )

            # 4d. Insert into OrderItems
            cur.execute(
                "INSERT INTO OrderItems (order_id, variant_id, quantity, price_at_purchase) VALUES (%s, %s, %s, %s);",
                (order_id, item['variant_id'], item['quantity'], price_at_purchase)
            )
            total_order_amount += price_at_purchase * item['quantity']

        # 5. Update the total amount for the order
        cur.execute(
            "UPDATE Orders SET total_amount = %s WHERE order_id = %s;",
            (total_order_amount, order_id)
        )

        # 6. If everything was successful, COMMIT the transaction
        conn.commit()
        # === TRANSACTION ENDS HERE ===

        return jsonify({"message": "Order created successfully", "order_id": order_id}), 201

    except Exception as e:
        # 7. If any error occurred at any step, ROLLBACK the transaction
        if conn:
            conn.rollback()
        return jsonify({"error": str(e)}), 500

    finally:
        # 8. Always close the cursor and connection
        if cur:
            cur.close()
        if conn:
            conn.close()

# In app.py, add this new route.

@app.route('/api/customers/<int:customer_id>/orders')
def get_customer_orders(customer_id):
    conn = None
    try:
        conn = get_db_connection()
        cur = conn.cursor()

        # Instead of a complex query, we make a simple CALL to our stored procedure.
        cur.execute("CALL get_customer_order_history(%s);", (customer_id,))
        
        # Then, we fetch the results from the temporary table it created.
        cur.execute("SELECT * FROM order_history_result;")
        orders_raw = cur.fetchall()

        # The column names from our temp table
        columns = [
            'order_id', 'order_date', 'status', 'total_amount', 
            'product_name', 'quantity', 'price_at_purchase', 'attributes'
        ]
        
        # Convert the list of tuples into a nice list of dictionaries
        order_history = []
        for row in orders_raw:
            order_history.append(dict(zip(columns, row)))

        return jsonify(order_history)

    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if conn:
            cur.close()
            conn.close()

# --- BOILERPLATE ---
if __name__ == '__main__':
    app.run(debug=True)